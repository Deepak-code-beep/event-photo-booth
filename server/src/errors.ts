/** Error that is safe to show to a booth user, with a machine-readable code. */
export class BoothError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly detail?: string;

  constructor(code: string, message: string, status = 400, detail?: string) {
    super(message);
    this.name = 'BoothError';
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

export const notConfigured = (channel: string, message: string): BoothError =>
  new BoothError(`${channel}_not_configured`, message, 503);

export function isEmail(value: string): boolean {
  if (value.length > 254) return false;
  return /^[^\s@,;:<>"]+@[^\s@.,;:<>"]+(\.[^\s@.,;:<>"]+)+$/.test(value);
}

/**
 * Normalise a phone number to bare international digits (no '+', no spaces).
 * Numbers typed without a country code fall back to the configured default.
 */
export function normalisePhone(raw: string, defaultCountryCode: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+') || trimmed.startsWith('00');
  let digits = trimmed.replace(/\D/g, '');

  if (trimmed.startsWith('00')) digits = digits.slice(2);

  if (!hasPlus) {
    // Strip a national trunk prefix such as the Indian/UK leading 0.
    if (digits.startsWith('0')) digits = digits.replace(/^0+/, '');
    const cc = defaultCountryCode.replace(/\D/g, '');
    if (cc !== '' && !digits.startsWith(cc)) digits = cc + digits;
  }

  if (digits.length < 8 || digits.length > 15) {
    throw new BoothError(
      'invalid_phone',
      'That phone number does not look right. Use the full number including country code.',
      400,
      `normalised value: ${digits}`
    );
  }
  return digits;
}
