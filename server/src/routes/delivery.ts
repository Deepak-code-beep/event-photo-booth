import { Router } from 'express';
import { config } from '../config';
import { BoothError, isEmail, normalisePhone } from '../errors';
import { asyncRoute, requireString } from '../http';
import { buildPhotoEmail, sendEmail } from '../email';
import { sendWhatsAppPhoto } from '../whatsapp';
import { getPhoto, readProcessedImage, updatePhoto } from '../storage';

export const deliveryRouter = Router();

deliveryRouter.post(
  '/api/send/email',
  asyncRoute(async (req, res) => {
    const photoId = requireString(req.body, 'photoId', 64);
    const contact = requireString(req.body, 'contact', 254);

    if (!isEmail(contact)) {
      throw new BoothError('invalid_email', 'That email address does not look right. Please check it.', 400);
    }

    const record = await getPhoto(photoId);
    const image = await readProcessedImage(record);

    await updatePhoto(photoId, {
      deliveryMethod: 'email',
      deliveryStatus: 'pending',
      contact: config.storage.storeContactDetails ? contact : undefined
    });

    try {
      const result = await sendEmail(
        buildPhotoEmail(contact, photoId, {
          filename: `${photoId}.${image.extension}`,
          content: image.buffer,
          contentType: image.mimeType
        })
      );
      await updatePhoto(photoId, { deliveryStatus: 'sent', deliveryError: undefined });
      res.json({ ok: true, channel: 'email', provider: result.provider, messageId: result.messageId });
    } catch (error) {
      await updatePhoto(photoId, {
        deliveryStatus: 'failed',
        deliveryError: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  })
);

deliveryRouter.post(
  '/api/send/whatsapp',
  asyncRoute(async (req, res) => {
    const photoId = requireString(req.body, 'photoId', 64);
    const contact = requireString(req.body, 'contact', 32);
    const phone = normalisePhone(contact, config.whatsapp.defaultCountryCode);

    const record = await getPhoto(photoId);
    const image = await readProcessedImage(record);

    await updatePhoto(photoId, {
      deliveryMethod: 'whatsapp',
      deliveryStatus: 'pending',
      contact: config.storage.storeContactDetails ? phone : undefined
    });

    try {
      const result = await sendWhatsAppPhoto({
        phone,
        image: image.buffer,
        mimeType: image.mimeType,
        filename: `${photoId}.${image.extension}`
      });

      const delivered = result.mode !== 'dev-link';
      await updatePhoto(photoId, {
        deliveryStatus: delivered ? 'sent' : 'failed',
        deliveryError: delivered ? undefined : 'Development fallback — no automatic delivery.'
      });

      res.json({
        ok: true,
        channel: 'whatsapp',
        delivered,
        mode: result.mode,
        messageId: result.messageId,
        devLink: result.devLink,
        note: result.note
      });
    } catch (error) {
      await updatePhoto(photoId, {
        deliveryStatus: 'failed',
        deliveryError: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  })
);
