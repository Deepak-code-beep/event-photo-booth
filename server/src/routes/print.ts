import { Router } from 'express';
import { config } from '../config';
import { asyncRoute, requireString } from '../http';
import { printImageFile, removeTempFile } from '../printer';
import { getPhoto, readProcessedImage, updatePhoto, writeTempImage } from '../storage';

export const printRouter = Router();

printRouter.post(
  '/api/print',
  asyncRoute(async (req, res) => {
    const photoId = requireString(req.body, 'photoId', 64);
    const requestedCopies = Number((req.body as { copies?: unknown }).copies);
    const copies = Number.isFinite(requestedCopies) && requestedCopies > 0
      ? Math.min(10, Math.round(requestedCopies))
      : config.printer.copies;

    const record = await getPhoto(photoId);
    const image = await readProcessedImage(record);

    await updatePhoto(photoId, { printStatus: 'pending' });

    // Windows printing needs a real file on disk, not a data URL.
    const tempPath = await writeTempImage(photoId, image);

    try {
      const result = await printImageFile(tempPath, copies);
      await updatePhoto(photoId, {
        printStatus: 'sent',
        printCopies: result.copies,
        printError: undefined,
        deliveryMethod: record.deliveryMethod ?? 'print'
      });
      res.json({
        ok: true,
        channel: 'print',
        printerName: result.printerName,
        copies: result.copies,
        dryRun: result.dryRun
      });
    } catch (error) {
      await updatePhoto(photoId, {
        printStatus: 'failed',
        printError: error instanceof Error ? error.message : String(error)
      });
      throw error;
    } finally {
      await removeTempFile(tempPath);
    }
  })
);
