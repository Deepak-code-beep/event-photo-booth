import { Router } from 'express';
import { asyncRoute, optionalString, requireString } from '../http';
import { getPhoto, readProcessedImage, savePhoto } from '../storage';

export const photosRouter = Router();

/** Stores the original capture, the composed final photo and a thumbnail. */
photosRouter.post(
  '/api/photos',
  asyncRoute(async (req, res) => {
    const original = requireString(req.body, 'original', 30_000_000);
    const processed = requireString(req.body, 'processed', 30_000_000);
    const borderId = requireString(req.body, 'borderId', 64);
    const borderName = optionalString(req.body, 'borderName') ?? borderId;
    const thumbnail = optionalString(req.body, 'thumbnail');

    const record = await savePhoto({ original, processed, thumbnail, borderId, borderName });

    res.json({
      ok: true,
      photoId: record.id,
      createdAt: record.createdAt
    });
  })
);

/** Used by the preview/admin screens to re-load a stored final photo. */
photosRouter.get(
  '/api/photos/:id/processed',
  asyncRoute(async (req, res) => {
    const record = await getPhoto(req.params.id);
    const image = await readProcessedImage(record);
    res.setHeader('Content-Type', image.mimeType);
    res.setHeader('Cache-Control', 'no-store');
    res.send(image.buffer);
  })
);

photosRouter.get(
  '/api/photos/:id',
  asyncRoute(async (req, res) => {
    const record = await getPhoto(req.params.id);
    res.json({
      ok: true,
      photo: {
        id: record.id,
        createdAt: record.createdAt,
        borderId: record.borderId,
        borderName: record.borderName,
        deliveryMethod: record.deliveryMethod,
        deliveryStatus: record.deliveryStatus,
        printStatus: record.printStatus,
        printCopies: record.printCopies
      }
    });
  })
);
