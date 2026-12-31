import type { BorderDefinition, PhotoAdjustments, PhotoFilter } from '../types';

/** 6 x 4 inch photo at 300 DPI. Change both values to print another size. */
export const OUTPUT_WIDTH = 1800;
export const OUTPUT_HEIGHT = 1200;
export const OUTPUT_ASPECT = OUTPUT_WIDTH / OUTPUT_HEIGHT;

export interface ComposeBranding {
  title: string;
  date: string;
  footer: string;
}

export class ComposeError extends Error {
  public readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'ComposeError';
    this.code = code;
  }
}

/** Resolves a public/ asset path for dev, production and file:// (Electron). */
export function resolveAssetUrl(src: string): string {
  if (/^(https?:|data:|blob:)/i.test(src)) return src;
  return new URL(src.replace(/^\//, ''), document.baseURI).href;
}

export function loadImage(src: string, errorCode: string, errorMessage: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new ComposeError(errorMessage, errorCode));
    image.src = src;
  });
}

function createCanvas(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new ComposeError('This machine could not prepare the photo (no canvas support).', 'no_canvas');
  }
  return context;
}

/** Draws `image` so it fills the canvas completely, cropping the overflow. */
function drawCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): void {
  const baseScale = Math.max(
    width / image.naturalWidth,
    height / image.naturalHeight,
  );

  const scale = baseScale * zoom;

  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;

  const x = (width - drawWidth) / 2 + offsetX;
  const y = (height - drawHeight) / 2 + offsetY;

  context.drawImage(
    image,
    x,
    y,
    drawWidth,
    drawHeight,
  );
}
function getFilter(filter: PhotoFilter): string {
  switch (filter) {
    case 'bw':
      return 'grayscale(1)';

    case 'retro80s':
      return 'sepia(.3) saturate(1.45) contrast(1.08) brightness(1.04)';

    case 'vintage':
      return 'sepia(.65) saturate(.8) contrast(.95) brightness(1.03)';

    case 'warm':
      return 'sepia(.18) saturate(1.3) contrast(1.04) brightness(1.03)';

    case 'cool':
      return 'saturate(.9) contrast(1.08) brightness(1.02) hue-rotate(12deg)';

    case 'cinematic':
      return 'saturate(.82) contrast(1.2) brightness(.97)';

    case 'noir':
      return 'grayscale(1) contrast(1.35) brightness(.9)';

    case 'normal':
    default:
      return 'none';
  }
}
function drawBranding(context: CanvasRenderingContext2D, branding: ComposeBranding): void {
  const baseline = OUTPUT_HEIGHT - 42;
  context.save();
  context.shadowColor = 'rgba(0, 0, 0, 0.85)';
  context.shadowBlur = 12;
  context.textBaseline = 'alphabetic';

  context.fillStyle = '#f2e7c9';
  context.font = '600 40px Bahnschrift, "Segoe UI Semibold", "Arial Narrow", sans-serif';
  context.textAlign = 'left';
  context.fillText(branding.title.toUpperCase(), 96, baseline);

  const rightText = [branding.date, branding.footer].filter(Boolean).join('   ·   ');
  if (rightText) {
    context.fillStyle = 'rgba(228, 236, 248, 0.82)';
    context.font = '400 30px Bahnschrift, "Segoe UI", sans-serif';
    context.textAlign = 'right';
    context.fillText(rightText.toUpperCase(), OUTPUT_WIDTH - 96, baseline);
  }
  context.restore();
}

/**
 * Combines the untouched capture with the chosen frame and event branding.
 * The original photo is never modified — this always produces a new image.
 */
export async function composePhoto(
  photoDataUrl: string,
  border: BorderDefinition,
  branding: ComposeBranding,
  adjustments: PhotoAdjustments,
): Promise<string> {
  const photo = await loadImage(photoDataUrl, 'photo_unreadable', 'The captured photo could not be read.');

  const context = createCanvas(OUTPUT_WIDTH, OUTPUT_HEIGHT);
  context.fillStyle = '#05070c';
  context.fillRect(0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);

  context.save();
  context.filter = getFilter(adjustments.filter);

  drawCover(
    context,
    photo,
    OUTPUT_WIDTH,
    OUTPUT_HEIGHT,
    adjustments.zoom,
    adjustments.offsetX,
    adjustments.offsetY,
  );

  context.restore();

  const frame = await loadImage(
    resolveAssetUrl(border.src),
    'border_missing',
    `The "${border.name}" frame artwork is missing from the booth.`
  );
  context.drawImage(frame, 0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);

  drawBranding(context, branding);

  try {
    return context.canvas.toDataURL('image/jpeg', 0.92);
  } catch (error) {
    throw new ComposeError(
      'The final photo could not be generated on this machine.',
      error instanceof Error && error.name === 'SecurityError' ? 'canvas_tainted' : 'encode_failed'
    );
  }
}

export async function createThumbnail(dataUrl: string, width = 480): Promise<string> {
  const image = await loadImage(dataUrl, 'photo_unreadable', 'The photo could not be read.');
  const height = Math.round(width / OUTPUT_ASPECT);
  const context = createCanvas(width, height);
  drawCover(
    context,
    image,
    width,
    height,
    1,
    0,
    0,
  );
  return context.canvas.toDataURL('image/jpeg', 0.7);
}

/** Printable test card used by the admin "Test printer" button. */
export function createPrinterTestImage(eventTitle: string): string {
  const context = createCanvas(OUTPUT_WIDTH, OUTPUT_HEIGHT);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);

  const bands = ['#000000', '#00a0e9', '#e2007a', '#ffe400', '#3ad07a', '#e23b3b'];
  const bandWidth = OUTPUT_WIDTH / bands.length;
  bands.forEach((colour, index) => {
    context.fillStyle = colour;
    context.fillRect(index * bandWidth, OUTPUT_HEIGHT - 260, bandWidth, 200);
  });

  context.strokeStyle = '#000000';
  context.lineWidth = 8;
  context.strokeRect(40, 40, OUTPUT_WIDTH - 80, OUTPUT_HEIGHT - 80);

  context.fillStyle = '#111111';
  context.textAlign = 'center';
  context.font = '700 84px Bahnschrift, "Segoe UI", sans-serif';
  context.fillText('PRINTER TEST', OUTPUT_WIDTH / 2, 320);
  context.font = '400 44px Bahnschrift, "Segoe UI", sans-serif';
  context.fillText(eventTitle.toUpperCase(), OUTPUT_WIDTH / 2, 410);
  context.font = '400 34px "Segoe UI", sans-serif';
  context.fillText(new Date().toLocaleString(), OUTPUT_WIDTH / 2, 500);
  context.fillText('If the colour bars reach the paper edges, alignment is correct.', OUTPUT_WIDTH / 2, 580);

  return context.canvas.toDataURL('image/jpeg', 0.9);
}
