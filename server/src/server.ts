import express from 'express';
import cors from 'cors';
import path from 'path';
import { config, emailConfigured, frontendDistExists, publicConfig, whatsappMode } from './config';
import { errorMiddleware } from './http';
import { logger } from './logger';
import { ensureDirectories, runRetentionCleanup } from './storage';
import { photosRouter } from './routes/photos';
import { deliveryRouter } from './routes/delivery';
import { printRouter } from './routes/print';
import { adminRouter } from './routes/admin';
import { isWindows } from './printer';

const app = express();

const origins = config.allowedOrigins === '*' ? true : config.allowedOrigins.split(',').map((o) => o.trim());
app.use(cors({ origin: origins, methods: ['GET', 'POST'], allowedHeaders: ['Content-Type', 'x-admin-token'] }));
app.use(express.json({ limit: '40mb' }));

app.use((req, _res, next) => {
  if (req.path.startsWith('/api/')) logger.info('api', `${req.method} ${req.path}`);
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'event-photo-booth', uptimeSeconds: Math.round(process.uptime()) });
});

app.get('/api/config', (_req, res) => {
  res.json({ ok: true, config: publicConfig() });
});

app.use(photosRouter);
app.use(deliveryRouter);
app.use(printRouter);
app.use(adminRouter);

// Optionally serve the built kiosk UI so the booth can run as a single process.
if (config.serveFrontend && frontendDistExists()) {
  app.use(express.static(config.frontendDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(config.frontendDist, 'index.html'));
  });
  logger.info('server', `Serving kiosk UI from ${config.frontendDist}`);
}

app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, code: 'not_found', message: 'That booth endpoint does not exist.' });
});

app.use(errorMiddleware);

function logStartupSummary(): void {
  logger.info('server', `Event: ${config.event.title}`);
  logger.info('server', `Photos directory: ${config.storage.photosDir}`);
  logger.info(
    'server',
    `Email: ${emailConfigured() ? `enabled (${config.email.provider})` : 'NOT configured'}`
  );
  logger.info('server', `WhatsApp: ${whatsappMode()}`);
  logger.info(
    'server',
    `Printing: ${
      config.printer.dryRun
        ? 'DRY RUN (no physical printing)'
        : isWindows()
          ? `enabled (${config.printer.name || 'Windows default printer'}, ${config.printer.widthInches}x${config.printer.heightInches}in)`
          : 'unavailable on this platform'
    }`
  );
  if (!config.admin.pin) {
    logger.warn('server', 'Admin login disabled until a unique ADMIN_PIN is configured.');
  }
}

function start(): void {
  ensureDirectories();
  logStartupSummary();

  const server = app.listen(config.port, config.host, () => {
    logger.info('server', `Booth service listening on http://${config.host}:${config.port}`);
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      logger.error('server', `Port ${config.port} is already in use. Close the other booth service and retry.`);
    } else {
      logger.error('server', 'The booth service could not start', error);
    }
    process.exit(1);
  });

  void runRetentionCleanup();
  const cleanupTimer = setInterval(() => {
    void runRetentionCleanup();
  }, 6 * 60 * 60 * 1000);
  cleanupTimer.unref();

  const shutdown = (signal: string) => {
    logger.info('server', `Received ${signal}, shutting down`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

// A live booth must never die silently in the middle of an event.
process.on('uncaughtException', (error) => {
  logger.error('process', 'Uncaught exception (service kept running)', error);
});
process.on('unhandledRejection', (reason) => {
  logger.error('process', 'Unhandled promise rejection (service kept running)', reason);
});

start();
