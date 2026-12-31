import type { BoothConfig, WhatsAppMode } from '../types';

const RAW_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? 'http://127.0.0.1:4242';
export const API_BASE = RAW_BASE.replace(/\/+$/, '');

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code = 'unknown_error', status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export const FALLBACK_CONFIG: BoothConfig = {
  eventTitle: 'EVENT PHOTO BOOTH',
  eventDate: '',
  eventBranding: 'EVENT PHOTO BOOTH',
  autoResetSeconds: 8,
  idleResetSeconds: 120,
  printDryRun: false,
  channels: { email: false, whatsapp: false, whatsappMode: 'off', print: false }
};

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  timeoutMs?: number;
  adminToken?: string;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, timeoutMs = 30000, adminToken } = options;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (adminToken) headers['x-admin-token'] = adminToken;

    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal
    });
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === 'AbortError';
    throw new ApiError(
      aborted
        ? 'The booth service took too long to answer. Please try again.'
        : 'The booth service is not responding. Ask the event staff to restart it.',
      aborted ? 'timeout' : 'service_unreachable'
    );
  } finally {
    window.clearTimeout(timer);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const data = payload as { message?: string; code?: string } | null;
    throw new ApiError(
      data?.message ?? `The booth service returned an error (${response.status}).`,
      data?.code ?? 'request_failed',
      response.status
    );
  }

  return payload as T;
}

export async function fetchConfig(): Promise<BoothConfig> {
  const data = await request<{ config: BoothConfig }>('/api/config', { timeoutMs: 8000 });
  return { ...FALLBACK_CONFIG, ...data.config, channels: { ...FALLBACK_CONFIG.channels, ...data.config.channels } };
}

export interface SavePhotoPayload {
  original: string;
  processed: string;
  thumbnail?: string;
  borderId: string;
  borderName: string;
}

export async function savePhoto(payload: SavePhotoPayload): Promise<string> {
  const data = await request<{ photoId: string }>('/api/photos', {
    method: 'POST',
    body: payload,
    timeoutMs: 45000
  });
  return data.photoId;
}

export interface EmailResult {
  provider: string;
}

export function sendByEmail(photoId: string, contact: string): Promise<EmailResult> {
  return request<EmailResult>('/api/send/email', {
    method: 'POST',
    body: { photoId, contact },
    timeoutMs: 45000
  });
}

export interface WhatsAppResult {
  delivered: boolean;
  mode: 'cloud-api' | 'cloud-api-template' | 'dev-link';
  devLink?: string;
  note?: string;
}

export function sendByWhatsApp(photoId: string, contact: string): Promise<WhatsAppResult> {
  return request<WhatsAppResult>('/api/send/whatsapp', {
    method: 'POST',
    body: { photoId, contact },
    timeoutMs: 60000
  });
}

export interface PrintResult {
  printerName: string;
  copies: number;
  dryRun: boolean;
}

export function printPhoto(photoId: string, copies?: number): Promise<PrintResult> {
  return request<PrintResult>('/api/print', {
    method: 'POST',
    body: { photoId, copies },
    timeoutMs: 120000
  });
}

/* ------------------------------ admin API ------------------------------ */

export interface AdminStats {
  photosTaken: number;
  softCopies: number;
  hardCopies: number;
  whatsappDeliveries: number;
  emailDeliveries: number;
  failedDeliveries: number;
  successfulPrints: number;
  failedPrints: number;
  lastPhotoAt: string | null;
  diskPhotos: number;
}

export interface AdminStatus {
  stats: AdminStats;
  config: BoothConfig;
  system: {
    platform: string;
    nodeVersion: string;
    uptimeSeconds: number;
    photosDir: string;
    retentionDays: number;
  };
  channels: {
    email: { configured: boolean; provider: string };
    whatsapp: { mode: WhatsAppMode };
    print: {
      configured: boolean;
      dryRun: boolean;
      configuredPrinter: string;
      printers: Array<{ name: string; isDefault: boolean; offline: boolean }>;
    };
  };
}

export async function adminLogin(pin: string): Promise<string> {
  const data = await request<{ token: string }>('/api/admin/login', {
    method: 'POST',
    body: { pin },
    timeoutMs: 10000
  });
  return data.token;
}

export function adminStatus(token: string): Promise<AdminStatus> {
  return request<AdminStatus>('/api/admin/status', { adminToken: token, timeoutMs: 30000 });
}

export interface AdminActionResult {
  message?: string;
  devLink?: string;
  mode?: string;
}

export function adminTestPrinter(token: string, image: string): Promise<AdminActionResult> {
  return request<AdminActionResult>('/api/admin/test/printer', {
    method: 'POST',
    body: { image },
    adminToken: token,
    timeoutMs: 120000
  });
}

export function adminTestEmail(token: string, contact: string): Promise<AdminActionResult> {
  return request<AdminActionResult>('/api/admin/test/email', {
    method: 'POST',
    body: { contact },
    adminToken: token,
    timeoutMs: 45000
  });
}

export function adminTestWhatsApp(token: string, contact?: string): Promise<AdminActionResult> {
  return request<AdminActionResult>('/api/admin/test/whatsapp', {
    method: 'POST',
    body: { contact },
    adminToken: token,
    timeoutMs: 45000
  });
}

export function adminClearQueue(token: string): Promise<AdminActionResult> {
  return request<AdminActionResult>('/api/admin/clear-queue', {
    method: 'POST',
    body: {},
    adminToken: token,
    timeoutMs: 45000
  });
}

export function adminRestart(token: string): Promise<AdminActionResult> {
  return request<AdminActionResult>('/api/admin/restart', {
    method: 'POST',
    body: {},
    adminToken: token,
    timeoutMs: 10000
  });
}

export function describeError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
