import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

/**
 * All configuration lives here. Secrets are read from server/.env only and are
 * never sent to the browser (see publicConfig() at the bottom of this file).
 */

const SERVER_ROOT = path.resolve(__dirname, '..');
const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

function str(name: string, fallback = ''): string {
  const value = process.env[name];
  return value === undefined || value.trim() === '' ? fallback : value.trim();
}

function num(name: string, fallback: number): number {
  const raw = str(name);
  if (raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function bool(name: string, fallback = false): boolean {
  const raw = str(name).toLowerCase();
  if (raw === '') return fallback;
  return raw === 'true' || raw === '1' || raw === 'yes';
}

export type EmailProvider = 'none' | 'resend' | 'sendgrid' | 'smtp';
export type WhatsAppMode = 'api' | 'dev' | 'off';

const emailProviderRaw = str('EMAIL_PROVIDER', 'none').toLowerCase();
const emailProvider: EmailProvider =
  emailProviderRaw === 'resend' || emailProviderRaw === 'sendgrid' || emailProviderRaw === 'smtp'
    ? emailProviderRaw
    : 'none';

const photosDir = str('PHOTOS_DIR') !== ''
  ? path.resolve(str('PHOTOS_DIR'))
  : path.join(PROJECT_ROOT, 'photos');

export const config = {
  projectRoot: PROJECT_ROOT,
  serverRoot: SERVER_ROOT,

  host: str('HOST', '127.0.0.1'),
  port: num('PORT', 4242),
  allowedOrigins: str('ALLOWED_ORIGINS', 'http://127.0.0.1:4242,http://localhost:4242,http://127.0.0.1:5173,http://localhost:5173'),

  event: {
    title: str('EVENT_TITLE', 'EVENT PHOTO BOOTH'),
    date: str('EVENT_DATE', ''),
    branding: str('EVENT_BRANDING', 'EVENT PHOTO BOOTH')
  },

  autoResetSeconds: num('AUTO_RESET_SECONDS', 8),
  idleResetSeconds: num('IDLE_RESET_SECONDS', 120),

  storage: {
    photosDir,
    originals: path.join(photosDir, 'originals'),
    processed: path.join(photosDir, 'processed'),
    thumbnails: path.join(photosDir, 'thumbnails'),
    metadata: path.join(photosDir, 'metadata'),
    tmp: path.join(photosDir, 'tmp'),
    retentionDays: num('PHOTO_RETENTION_DAYS', 0),
    storeContactDetails: bool('STORE_CONTACT_DETAILS', false),
    maxImageBytes: num('MAX_IMAGE_BYTES', 20 * 1024 * 1024)
  },

  email: {
    provider: emailProvider,
    fromEmail: str('FROM_EMAIL'),
    fromName: str('FROM_NAME', 'Event Photo Booth'),
    subject: str('EMAIL_SUBJECT', 'Your Event Photo'),
    resendApiKey: str('RESEND_API_KEY'),
    sendgridApiKey: str('SENDGRID_API_KEY'),
    smtp: {
      host: str('SMTP_HOST'),
      port: num('SMTP_PORT', 587),
      secure: bool('SMTP_SECURE', false),
      user: str('SMTP_USER'),
      pass: str('SMTP_PASS')
    }
  },

  whatsapp: {
    token: str('WHATSAPP_TOKEN'),
    phoneNumberId: str('WHATSAPP_PHONE_NUMBER_ID'),
    apiVersion: str('WHATSAPP_API_VERSION', 'v21.0'),
    templateName: str('WHATSAPP_TEMPLATE_NAME'),
    templateLanguage: str('WHATSAPP_TEMPLATE_LANGUAGE', 'en_US'),
    defaultCountryCode: str('WHATSAPP_DEFAULT_COUNTRY_CODE', '91'),
    devFallback: bool('WHATSAPP_DEV_FALLBACK', false),
    caption: str('WHATSAPP_CAPTION', 'Thanks for visiting the photo booth. Here is your photo!')
  },

  printer: {
    name: str('PRINTER_NAME'),
    widthInches: num('PRINT_WIDTH', 6),
    heightInches: num('PRINT_HEIGHT', 4),
    copies: Math.max(1, Math.round(num('PRINT_COPIES', 1))),
    timeoutMs: num('PRINT_TIMEOUT_MS', 90000),
    dryRun: bool('PRINT_DRY_RUN', true)
  },

  admin: {
    pin: str('ADMIN_PIN'),
    sessionMinutes: num('ADMIN_SESSION_MINUTES', 30),
    allowRestart: bool('ADMIN_ALLOW_RESTART', false)
  },

  serveFrontend: bool('SERVE_FRONTEND', true),
  frontendDist: path.join(PROJECT_ROOT, 'frontend', 'dist')
} as const;

export function whatsappMode(): WhatsAppMode {
  if (config.whatsapp.token !== '' && config.whatsapp.phoneNumberId !== '') return 'api';
  if (config.whatsapp.devFallback) return 'dev';
  return 'off';
}

export function emailConfigured(): boolean {
  if (config.email.provider === 'none' || config.email.fromEmail === '') return false;
  if (config.email.provider === 'resend') return config.email.resendApiKey !== '';
  if (config.email.provider === 'sendgrid') return config.email.sendgridApiKey !== '';
  return config.email.smtp.host !== '';
}

export function printingConfigured(): boolean {
  return config.printer.dryRun || process.platform === 'win32';
}

/** Everything in here is safe to expose to the browser. No secrets. */
export function publicConfig() {
  return {
    eventTitle: config.event.title,
    eventDate: config.event.date,
    eventBranding: config.event.branding,
    autoResetSeconds: config.autoResetSeconds,
    idleResetSeconds: config.idleResetSeconds,
    printDryRun: config.printer.dryRun,
    channels: {
      email: emailConfigured(),
      whatsapp: whatsappMode() !== 'off',
      whatsappMode: whatsappMode(),
      print: printingConfigured()
    }
  };
}

export function frontendDistExists(): boolean {
  return fs.existsSync(path.join(config.frontendDist, 'index.html'));
}
