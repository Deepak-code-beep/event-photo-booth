import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { config } from './config';
import { BoothError } from './errors';
import { logger } from './logger';

export type DeliveryMethod = 'whatsapp' | 'email' | 'print';
export type DeliveryStatus = 'pending' | 'sent' | 'failed' | 'none';

export interface PhotoRecord {
  id: string;
  createdAt: string;
  borderId: string;
  borderName: string;
  deliveryMethod: DeliveryMethod | null;
  deliveryStatus: DeliveryStatus;
  deliveryError?: string;
  printStatus: DeliveryStatus;
  printError?: string;
  printCopies: number;
  contact?: string;
  files: {
    original: string;
    processed: string;
    thumbnail?: string;
  };
}

const ID_PREFIX = 'TW';

export function ensureDirectories(): void {
  for (const dir of [
    config.storage.photosDir,
    config.storage.originals,
    config.storage.processed,
    config.storage.thumbnails,
    config.storage.metadata,
    config.storage.tmp
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/** Example: TW-20260921-205431-A82F */
export function generatePhotoId(): string {
  const now = new Date();
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${ID_PREFIX}-${date}-${time}-${suffix}`;
}

export function isValidPhotoId(id: string): boolean {
  return /^TW-\d{8}-\d{6}-[0-9A-F]{4}$/.test(id);
}

export interface DecodedImage {
  buffer: Buffer;
  extension: string;
  mimeType: string;
}

export function decodeDataUrl(dataUrl: string, field: string): DecodedImage {
  const match = /^data:(image\/(png|jpeg|jpg|webp));base64,([\s\S]+)$/i.exec(dataUrl ?? '');
  if (!match) {
    throw new BoothError('invalid_image', `The ${field} image could not be read.`, 400);
  }
  const mimeType = match[1].toLowerCase();
  const buffer = Buffer.from(match[3], 'base64');
  if (buffer.length === 0) {
    throw new BoothError('invalid_image', `The ${field} image was empty.`, 400);
  }
  if (buffer.length > config.storage.maxImageBytes) {
    throw new BoothError('image_too_large', `The ${field} image is too large.`, 413);
  }
  const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  return { buffer, extension, mimeType };
}

export interface SavePhotoInput {
  original: string;
  processed: string;
  thumbnail?: string;
  borderId: string;
  borderName: string;
}

export async function savePhoto(input: SavePhotoInput): Promise<PhotoRecord> {
  ensureDirectories();
  const id = generatePhotoId();

  const original = decodeDataUrl(input.original, 'original');
  const processed = decodeDataUrl(input.processed, 'final');

  const originalPath = path.join(config.storage.originals, `${id}.${original.extension}`);
  const processedPath = path.join(config.storage.processed, `${id}.${processed.extension}`);

  await fsp.writeFile(originalPath, original.buffer, { flag: 'wx' });
  await fsp.writeFile(processedPath, processed.buffer, { flag: 'wx' });

  let thumbnailPath: string | undefined;
  if (input.thumbnail) {
    try {
      const thumb = decodeDataUrl(input.thumbnail, 'thumbnail');
      thumbnailPath = path.join(config.storage.thumbnails, `${id}.${thumb.extension}`);
      await fsp.writeFile(thumbnailPath, thumb.buffer, { flag: 'wx' });
    } catch (error) {
      logger.warn('storage', `Thumbnail for ${id} was skipped`, error);
      thumbnailPath = undefined;
    }
  }

  const record: PhotoRecord = {
    id,
    createdAt: new Date().toISOString(),
    borderId: input.borderId,
    borderName: input.borderName,
    deliveryMethod: null,
    deliveryStatus: 'none',
    printStatus: 'none',
    printCopies: 0,
    files: {
      original: originalPath,
      processed: processedPath,
      thumbnail: thumbnailPath
    }
  };

  await writeRecord(record);
  logger.info('storage', `Saved photo ${id} (frame: ${input.borderName})`);
  return record;
}

function metadataPath(id: string): string {
  return path.join(config.storage.metadata, `${id}.json`);
}

async function writeRecord(record: PhotoRecord): Promise<void> {
  await fsp.writeFile(metadataPath(record.id), JSON.stringify(record, null, 2), 'utf8');
}

export async function getPhoto(id: string): Promise<PhotoRecord> {
  if (!isValidPhotoId(id)) {
    throw new BoothError('invalid_photo_id', 'That photo reference is not valid.', 400);
  }
  try {
    const raw = await fsp.readFile(metadataPath(id), 'utf8');
    return JSON.parse(raw) as PhotoRecord;
  } catch {
    throw new BoothError('photo_not_found', 'That photo is no longer available on the booth.', 404);
  }
}

export async function updatePhoto(id: string, patch: Partial<PhotoRecord>): Promise<PhotoRecord> {
  const record = await getPhoto(id);
  const updated: PhotoRecord = { ...record, ...patch, files: record.files, id: record.id };
  if (!config.storage.storeContactDetails) delete updated.contact;
  await writeRecord(updated);
  return updated;
}

export async function readProcessedImage(record: PhotoRecord): Promise<DecodedImage> {
  try {
    const buffer = await fsp.readFile(record.files.processed);
    const extension = path.extname(record.files.processed).replace('.', '').toLowerCase() || 'jpg';
    const mimeType = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg';
    return { buffer, extension, mimeType };
  } catch (error) {
    throw new BoothError(
      'image_read_failed',
      'The final photo file could not be read from disk.',
      500,
      String(error)
    );
  }
}

export interface BoothStats {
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

export async function computeStats(): Promise<BoothStats> {
  ensureDirectories();
  const stats: BoothStats = {
    photosTaken: 0,
    softCopies: 0,
    hardCopies: 0,
    whatsappDeliveries: 0,
    emailDeliveries: 0,
    failedDeliveries: 0,
    successfulPrints: 0,
    failedPrints: 0,
    lastPhotoAt: null,
    diskPhotos: 0
  };

  const files = await fsp.readdir(config.storage.metadata);
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    try {
      const record = JSON.parse(
        await fsp.readFile(path.join(config.storage.metadata, file), 'utf8')
      ) as PhotoRecord;
      stats.photosTaken += 1;
      if (!stats.lastPhotoAt || record.createdAt > stats.lastPhotoAt) stats.lastPhotoAt = record.createdAt;
      if (record.deliveryStatus === 'sent') {
        stats.softCopies += 1;
        if (record.deliveryMethod === 'whatsapp') stats.whatsappDeliveries += 1;
        if (record.deliveryMethod === 'email') stats.emailDeliveries += 1;
      }
      if (record.deliveryStatus === 'failed') stats.failedDeliveries += 1;
      if (record.printStatus === 'sent') {
        stats.successfulPrints += 1;
        stats.hardCopies += 1;
      }
      if (record.printStatus === 'failed') stats.failedPrints += 1;
    } catch (error) {
      logger.warn('storage', `Unreadable metadata file ${file}`, error);
    }
  }

  stats.diskPhotos = (await fsp.readdir(config.storage.processed)).length;
  return stats;
}

/** Deletes photos older than PHOTO_RETENTION_DAYS. 0 disables cleanup. */
export async function runRetentionCleanup(): Promise<number> {
  const days = config.storage.retentionDays;
  if (!days || days <= 0) return 0;
  ensureDirectories();

  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  let removed = 0;

  for (const dir of [
    config.storage.originals,
    config.storage.processed,
    config.storage.thumbnails,
    config.storage.metadata,
    config.storage.tmp
  ]) {
    let entries: string[] = [];
    try {
      entries = await fsp.readdir(dir);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry);
      try {
        const stat = await fsp.stat(full);
        if (stat.isFile() && stat.mtimeMs < cutoff) {
          await fsp.unlink(full);
          removed += 1;
        }
      } catch (error) {
        logger.warn('storage', `Could not remove ${full}`, error);
      }
    }
  }

  if (removed > 0) logger.info('storage', `Retention cleanup removed ${removed} file(s)`);
  return removed;
}

/** Removes temporary spool files. Used by the admin "Clear queue" button. */
export async function clearTempFiles(): Promise<number> {
  ensureDirectories();
  let removed = 0;
  const entries = await fsp.readdir(config.storage.tmp);
  for (const entry of entries) {
    try {
      await fsp.unlink(path.join(config.storage.tmp, entry));
      removed += 1;
    } catch (error) {
      logger.warn('storage', `Could not delete temp file ${entry}`, error);
    }
  }
  return removed;
}

export async function writeTempImage(id: string, image: DecodedImage): Promise<string> {
  ensureDirectories();
  const file = path.join(config.storage.tmp, `${id}-${Date.now()}.${image.extension}`);
  await fsp.writeFile(file, image.buffer);
  return file;
}
