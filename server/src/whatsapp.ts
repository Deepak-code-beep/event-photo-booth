import { config, whatsappMode } from './config';
import { BoothError, notConfigured } from './errors';
import { logger } from './logger';

/**
 * Real WhatsApp delivery uses the Meta WhatsApp Business Cloud API:
 *   1. upload the JPEG to /{PHONE_NUMBER_ID}/media  -> media id
 *   2. send a message referencing that media id
 *
 * Meta only allows a free-form image message inside the 24-hour customer
 * service window (i.e. the guest messaged the business first). Outside that
 * window an approved template with an image header is required, which is why
 * WHATSAPP_TEMPLATE_NAME exists. When the API refuses, we report the real
 * reason instead of claiming success.
 */

const REQUEST_TIMEOUT_MS = 25000;

export type WhatsAppDeliveryMode = 'cloud-api' | 'cloud-api-template' | 'dev-link';

export interface WhatsAppResult {
  mode: WhatsAppDeliveryMode;
  messageId?: string;
  devLink?: string;
  note?: string;
}

interface GraphError {
  error?: {
    message?: string;
    code?: number;
    error_subcode?: number;
    error_data?: { details?: string };
  };
}

function graphUrl(pathname: string): string {
  return `https://graph.facebook.com/${config.whatsapp.apiVersion}/${pathname}`;
}

async function withTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    throw new BoothError(
      aborted ? 'whatsapp_timeout' : 'whatsapp_network_error',
      aborted
        ? 'WhatsApp did not respond in time. Please try again.'
        : 'The booth could not reach WhatsApp. Check the internet connection.',
      502,
      String(error)
    );
  } finally {
    clearTimeout(timer);
  }
}

function graphFailure(code: string, response: Response, body: GraphError): BoothError {
  const apiMessage = body.error?.message ?? `HTTP ${response.status}`;
  const details = body.error?.error_data?.details ?? '';
  const subcode = body.error?.code;

  let userMessage = 'WhatsApp refused to send the photo. Try email or a printed copy instead.';
  if (subcode === 131047 || subcode === 131026 || /re-engagement|24 hour/i.test(apiMessage)) {
    userMessage =
      'WhatsApp will not deliver to this number right now (the 24-hour messaging window is closed). Try email or a printed copy.';
  } else if (subcode === 190) {
    userMessage = 'The WhatsApp access token on this booth has expired. Please tell the event staff.';
  } else if (subcode === 100) {
    userMessage = 'WhatsApp rejected the request. Please tell the event staff.';
  }

  return new BoothError(code, userMessage, 502, `Graph API: ${apiMessage} ${details}`.trim());
}

async function uploadMedia(image: Buffer, mimeType: string, filename: string): Promise<string> {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mimeType);
  form.append('file', new Blob([new Uint8Array(image)], { type: mimeType }), filename);

  const response = await withTimeout(graphUrl(`${config.whatsapp.phoneNumberId}/media`), {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.whatsapp.token}` },
    body: form
  });

  const body = (await response.json().catch(() => ({}))) as GraphError & { id?: string };
  if (!response.ok || !body.id) {
    throw graphFailure('whatsapp_upload_failed', response, body);
  }
  return body.id;
}

async function sendMessage(payload: Record<string, unknown>): Promise<string> {
  const response = await withTimeout(graphUrl(`${config.whatsapp.phoneNumberId}/messages`), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.whatsapp.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  const body = (await response.json().catch(() => ({}))) as GraphError & {
    messages?: Array<{ id: string }>;
  };
  if (!response.ok || !body.messages?.length) {
    throw graphFailure('whatsapp_send_failed', response, body);
  }
  return body.messages[0].id;
}

export interface SendWhatsAppPhotoInput {
  phone: string;
  image: Buffer;
  mimeType: string;
  filename: string;
}

export async function sendWhatsAppPhoto(input: SendWhatsAppPhotoInput): Promise<WhatsAppResult> {
  const mode = whatsappMode();

  if (mode === 'off') {
    throw notConfigured(
      'whatsapp',
      'WhatsApp delivery is not configured on this booth. Ask the organiser to set WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID in server/.env.'
    );
  }

  if (mode === 'dev') {
    // Development/testing only: a wa.me link cannot deliver an image on its own.
    const link = `https://wa.me/${input.phone}`;
    logger.warn(
      'whatsapp',
      `DEV FALLBACK for ${input.phone} — no image was delivered automatically (${link})`
    );
    return {
      mode: 'dev-link',
      devLink: link,
      note: 'Development fallback: WhatsApp API credentials are missing, so no image was delivered automatically.'
    };
  }

  logger.info('whatsapp', `Uploading photo for ${input.phone}`);
  const mediaId = await uploadMedia(input.image, input.mimeType, input.filename);

  if (config.whatsapp.templateName !== '') {
    const messageId = await sendMessage({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: input.phone,
      type: 'template',
      template: {
        name: config.whatsapp.templateName,
        language: { code: config.whatsapp.templateLanguage },
        components: [
          {
            type: 'header',
            parameters: [{ type: 'image', image: { id: mediaId } }]
          }
        ]
      }
    });
    logger.info('whatsapp', `Template message ${messageId} sent to ${input.phone}`);
    return { mode: 'cloud-api-template', messageId };
  }

  const messageId = await sendMessage({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: input.phone,
    type: 'image',
    image: { id: mediaId, caption: config.whatsapp.caption }
  });

  logger.info('whatsapp', `Image message ${messageId} sent to ${input.phone}`);
  return { mode: 'cloud-api', messageId };
}

/** Used by the admin panel to verify credentials without messaging a guest. */
export async function verifyWhatsAppCredentials(): Promise<{ displayName?: string; verified: boolean }> {
  if (whatsappMode() !== 'api') {
    throw notConfigured('whatsapp', 'WhatsApp API credentials are not configured on this booth.');
  }
  const response = await withTimeout(
    `${graphUrl(config.whatsapp.phoneNumberId)}?fields=display_phone_number,verified_name,quality_rating`,
    { headers: { Authorization: `Bearer ${config.whatsapp.token}` } }
  );
  const body = (await response.json().catch(() => ({}))) as GraphError & {
    verified_name?: string;
    display_phone_number?: string;
  };
  if (!response.ok) throw graphFailure('whatsapp_auth_failed', response, body);
  return {
    verified: true,
    displayName: body.verified_name ?? body.display_phone_number
  };
}
