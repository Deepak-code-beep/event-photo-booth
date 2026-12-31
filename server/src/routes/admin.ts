import crypto from 'crypto';
import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { config, emailConfigured, printingConfigured, publicConfig, whatsappMode } from '../config';
import { BoothError, isEmail, normalisePhone } from '../errors';
import { asyncRoute, optionalString, requireString } from '../http';
import { buildPhotoEmail, sendEmail } from '../email';
import { verifyWhatsAppCredentials } from '../whatsapp';
import { clearPrintQueue, listPrinters, printImageFile, removeTempFile, resolvePrinterName } from '../printer';
import {
  clearTempFiles,
  computeStats,
  decodeDataUrl,
  runRetentionCleanup,
  writeTempImage
} from '../storage';
import { logger } from '../logger';

export const adminRouter = Router();

interface AdminSession {
  expiresAt: number;
}

const sessions = new Map<string, AdminSession>();

function pruneSessions(): void {
  const now = Date.now();
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token);
  }
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  pruneSessions();
  const token = String(req.header('x-admin-token') ?? '');
  const session = sessions.get(token);
  if (!session) {
    next(new BoothError('admin_unauthorised', 'Admin session expired. Enter the PIN again.', 401));
    return;
  }
  session.expiresAt = Date.now() + config.admin.sessionMinutes * 60 * 1000;
  next();
}

// Simple brute-force guard for the PIN keypad.
let failedAttempts = 0;
let lockedUntil = 0;

adminRouter.post(
  '/api/admin/login',
  asyncRoute(async (req, res) => {
    if (!config.admin.pin) throw new BoothError('admin_disabled', 'Set a private admin PIN in the local configuration.', 403);
    const pin = requireString(req.body, 'pin', 32);

    if (Date.now() < lockedUntil) {
      throw new BoothError('admin_locked', 'Too many attempts. Wait a minute and try again.', 429);
    }

    if (!constantTimeEquals(pin, config.admin.pin)) {
      failedAttempts += 1;
      if (failedAttempts >= 5) {
        lockedUntil = Date.now() + 60_000;
        failedAttempts = 0;
      }
      throw new BoothError('admin_invalid_pin', 'That PIN is not correct.', 401);
    }

    failedAttempts = 0;
    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, { expiresAt: Date.now() + config.admin.sessionMinutes * 60 * 1000 });
    logger.info('admin', 'Admin session opened');
    res.json({ ok: true, token, expiresInMinutes: config.admin.sessionMinutes });
  })
);

adminRouter.post('/api/admin/logout', requireAdmin, (req, res) => {
  sessions.delete(String(req.header('x-admin-token') ?? ''));
  res.json({ ok: true });
});

adminRouter.get(
  '/api/admin/status',
  requireAdmin,
  asyncRoute(async (_req, res) => {
    const stats = await computeStats();
    const printers = await listPrinters().catch(() => []);
    res.json({
      ok: true,
      stats,
      config: publicConfig(),
      system: {
        platform: process.platform,
        nodeVersion: process.version,
        uptimeSeconds: Math.round(process.uptime()),
        photosDir: config.storage.photosDir,
        retentionDays: config.storage.retentionDays
      },
      channels: {
        email: { configured: emailConfigured(), provider: config.email.provider },
        whatsapp: { mode: whatsappMode() },
        print: {
          configured: printingConfigured(),
          dryRun: config.printer.dryRun,
          configuredPrinter: config.printer.name || '(Windows default)',
          printers: printers.map((printer) => ({
            name: printer.name,
            isDefault: printer.isDefault,
            offline: printer.workOffline
          }))
        }
      }
    });
  })
);

adminRouter.post(
  '/api/admin/test/printer',
  requireAdmin,
  asyncRoute(async (req, res) => {
    // The frontend renders a test card on a canvas and posts it here, so the
    // whole capture -> compose -> print path is exercised for real.
    const image = decodeDataUrl(requireString(req.body, 'image', 30_000_000), 'test');
    const tempPath = await writeTempImage('TEST-PRINT', image);
    try {
      const result = await printImageFile(tempPath, 1);
      res.json({
        ok: true,
        message: result.dryRun
          ? 'Dry run enabled: the job was not sent to a physical printer.'
          : `Test page sent to ${result.printerName}.`,
        printerName: result.printerName,
        dryRun: result.dryRun
      });
    } finally {
      await removeTempFile(tempPath);
    }
  })
);

adminRouter.get(
  '/api/admin/test/printer',
  requireAdmin,
  asyncRoute(async (_req, res) => {
    const printers = await listPrinters();
    const resolved = await resolvePrinterName();
    res.json({
      ok: true,
      resolvedPrinter: resolved || '(none found)',
      printers
    });
  })
);

adminRouter.post(
  '/api/admin/test/email',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const to = requireString(req.body, 'contact', 254);
    if (!isEmail(to)) throw new BoothError('invalid_email', 'That email address does not look right.', 400);

    const message = buildPhotoEmail(to, 'BOOTH-TEST', {
      filename: 'booth-test.txt',
      content: Buffer.from('Event photo booth test attachment.', 'utf8'),
      contentType: 'text/plain'
    });
    message.subject = 'Photo booth test email';

    const result = await sendEmail(message);
    res.json({ ok: true, message: `Test email sent via ${result.provider}.`, provider: result.provider });
  })
);

adminRouter.post(
  '/api/admin/test/whatsapp',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const mode = whatsappMode();
    if (mode === 'off') {
      throw new BoothError(
        'whatsapp_not_configured',
        'WhatsApp is not configured. Set WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID in server/.env.',
        503
      );
    }
    if (mode === 'dev') {
      const phone = optionalString(req.body, 'contact');
      res.json({
        ok: true,
        mode,
        message:
          'Development fallback is active. Links can be generated for testing but no image is delivered automatically.',
        devLink: phone ? `https://wa.me/${normalisePhone(phone, config.whatsapp.defaultCountryCode)}` : undefined
      });
      return;
    }

    const verification = await verifyWhatsAppCredentials();
    res.json({
      ok: true,
      mode,
      message: `WhatsApp credentials are valid${verification.displayName ? ` (${verification.displayName})` : ''}.`
    });
  })
);

adminRouter.post(
  '/api/admin/clear-queue',
  requireAdmin,
  asyncRoute(async (_req, res) => {
    const queueMessage = await clearPrintQueue();
    const removed = await clearTempFiles();
    res.json({ ok: true, message: `${queueMessage}. Removed ${removed} temporary file(s).` });
  })
);

adminRouter.post(
  '/api/admin/cleanup',
  requireAdmin,
  asyncRoute(async (_req, res) => {
    const removed = await runRetentionCleanup();
    res.json({
      ok: true,
      message:
        config.storage.retentionDays > 0
          ? `Retention cleanup removed ${removed} file(s).`
          : 'Retention is disabled (PHOTO_RETENTION_DAYS=0).'
    });
  })
);

adminRouter.post('/api/admin/restart', requireAdmin, (_req, res) => {
  if (!config.admin.allowRestart) {
    res.status(403).json({
      ok: false,
      code: 'restart_disabled',
      message: 'Restart is disabled on this booth (ADMIN_ALLOW_RESTART=false).'
    });
    return;
  }
  logger.warn('admin', 'Restart requested from the admin panel — exiting process');
  res.json({ ok: true, message: 'Booth service is restarting.' });
  setTimeout(() => process.exit(0), 600);
});
