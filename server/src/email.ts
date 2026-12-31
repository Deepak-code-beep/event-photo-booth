import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { config, emailConfigured } from './config';
import { BoothError, notConfigured } from './errors';
import { logger } from './logger';

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachment?: EmailAttachment;
}

export interface SendEmailResult {
  provider: string;
  messageId?: string;
}

const REQUEST_TIMEOUT_MS = 20000;

let smtpTransport: Transporter | null = null;

function fromHeader(): string {
  return `${config.email.fromName} <${config.email.fromEmail}>`;
}

function assertConfigured(): void {
  if (!emailConfigured()) {
    throw notConfigured(
      'email',
      'Email delivery is not configured on this booth. Ask the organiser to set EMAIL_PROVIDER, the API key and FROM_EMAIL in server/.env.'
    );
  }
}

async function postJson(url: string, apiKey: string, body: unknown): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    throw new BoothError(
      aborted ? 'email_timeout' : 'email_network_error',
      aborted
        ? 'The email service did not respond in time. Please try again.'
        : 'The booth could not reach the email service. Check the internet connection.',
      502,
      String(error)
    );
  } finally {
    clearTimeout(timer);
  }
}

async function sendWithResend(input: SendEmailInput): Promise<SendEmailResult> {
  const payload: Record<string, unknown> = {
    from: fromHeader(),
    to: [input.to],
    subject: input.subject,
    text: input.text,
    html: input.html
  };
  if (input.attachment) {
    payload.attachments = [
      {
        filename: input.attachment.filename,
        content: input.attachment.content.toString('base64')
      }
    ];
  }

  const response = await postJson('https://api.resend.com/emails', config.email.resendApiKey, payload);
  const body = (await response.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };

  if (!response.ok) {
    throw new BoothError(
      'email_send_failed',
      'The email service rejected the message. The photo was not sent.',
      502,
      `Resend ${response.status}: ${body.name ?? ''} ${body.message ?? ''}`.trim()
    );
  }
  return { provider: 'resend', messageId: body.id };
}

async function sendWithSendGrid(input: SendEmailInput): Promise<SendEmailResult> {
  const payload: Record<string, unknown> = {
    personalizations: [{ to: [{ email: input.to }] }],
    from: { email: config.email.fromEmail, name: config.email.fromName },
    subject: input.subject,
    content: [
      { type: 'text/plain', value: input.text },
      { type: 'text/html', value: input.html }
    ]
  };
  if (input.attachment) {
    payload.attachments = [
      {
        content: input.attachment.content.toString('base64'),
        filename: input.attachment.filename,
        type: input.attachment.contentType,
        disposition: 'attachment'
      }
    ];
  }

  const response = await postJson(
    'https://api.sendgrid.com/v3/mail/send',
    config.email.sendgridApiKey,
    payload
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new BoothError(
      'email_send_failed',
      'The email service rejected the message. The photo was not sent.',
      502,
      `SendGrid ${response.status}: ${detail.slice(0, 400)}`
    );
  }
  return { provider: 'sendgrid', messageId: response.headers.get('x-message-id') ?? undefined };
}

function getSmtpTransport(): Transporter {
  if (smtpTransport) return smtpTransport;
  smtpTransport = nodemailer.createTransport({
    host: config.email.smtp.host,
    port: config.email.smtp.port,
    secure: config.email.smtp.secure,
    auth:
      config.email.smtp.user !== ''
        ? { user: config.email.smtp.user, pass: config.email.smtp.pass }
        : undefined,
    connectionTimeout: REQUEST_TIMEOUT_MS,
    greetingTimeout: REQUEST_TIMEOUT_MS,
    socketTimeout: REQUEST_TIMEOUT_MS
  });
  return smtpTransport;
}

async function sendWithSmtp(input: SendEmailInput): Promise<SendEmailResult> {
  try {
    const info = await getSmtpTransport().sendMail({
      from: fromHeader(),
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
      attachments: input.attachment
        ? [
            {
              filename: input.attachment.filename,
              content: input.attachment.content,
              contentType: input.attachment.contentType
            }
          ]
        : undefined
    });
    return { provider: 'smtp', messageId: info.messageId };
  } catch (error) {
    throw new BoothError(
      'email_send_failed',
      'The mail server refused the message. The photo was not sent.',
      502,
      String(error)
    );
  }
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  assertConfigured();
  logger.info('email', `Sending photo to ${input.to} via ${config.email.provider}`);

  switch (config.email.provider) {
    case 'resend':
      return sendWithResend(input);
    case 'sendgrid':
      return sendWithSendGrid(input);
    case 'smtp':
      return sendWithSmtp(input);
    default:
      throw notConfigured('email', 'Email delivery is not configured on this booth.');
  }
}

export function buildPhotoEmail(
  to: string,
  photoId: string,
  attachment: EmailAttachment
): SendEmailInput {
  const eventTitle = config.event.title;
  const subject = `${config.email.subject} 📸`;
  const text = [
    'Thank you for visiting the event photo booth.',
    'Your photo is attached.',
    '',
    eventTitle,
    `Photo reference: ${photoId}`
  ].join('\n');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#07080d;font-family:Segoe UI,Arial,sans-serif;color:#e8ecf5;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#0d1018;border:1px solid #1e2636;border-radius:12px;">
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 6px;font-size:13px;letter-spacing:2px;color:#c8a24a;">${escapeHtml(eventTitle)}</p>
          <h1 style="margin:0 0 16px;font-size:24px;color:#ffffff;">Your photo is here</h1>
          <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#b9c2d4;">
            Thank you for visiting the event photo booth. Your photo is attached to this email.
          </p>
          <p style="margin:0;font-size:12px;color:#6d778c;">Photo reference: ${escapeHtml(photoId)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { to, subject, text, html, attachment };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
