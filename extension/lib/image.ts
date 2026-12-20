/** Limits for every image we send to Clothsy (docs/PLAN.md §3). */
export const MAX_LONG_SIDE = 1600;
export const MAX_JPEG_BYTES = 1.5 * 1024 * 1024;
/** Tried in order until the JPEG fits within MAX_JPEG_BYTES. */
export const JPEG_QUALITIES = [0.85, 0.75, 0.65, 0.55] as const;

/** Scales a size down so its long side is at most `maxSide`, keeping the aspect ratio. Never scales up. */
export function fitWithin(width: number, height: number, maxSide = MAX_LONG_SIDE): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Fetches a garment photo from the shopper's browser (host permissions, no CORS) as an upload-ready JPEG. */
export async function fetchGarmentJpeg(url: string): Promise<Blob> {
  const res = await fetch(url, { credentials: 'omit' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for the product photo`);
  return (await normalizeToJpeg(await res.blob())).blob;
}

export interface NormalizedImage {
  blob: Blob;
  width: number;
  height: number;
  quality: number;
  sourceWidth: number;
  sourceHeight: number;
}

/**
 * Decodes any image the browser supports (JPEG, PNG, WebP, AVIF) and re-encodes it as a JPEG
 * within the limits above. Uses OffscreenCanvas, so it runs in the service worker too.
 */
export async function normalizeToJpeg(source: Blob): Promise<NormalizedImage> {
  // Apply the EXIF orientation before re-encoding (which drops EXIF, GPS included), or phone photos turn sideways.
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  const { width: sourceWidth, height: sourceHeight } = bitmap;
  const { width, height } = fitWithin(sourceWidth, sourceHeight);

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  // JPEG has no alpha channel: flatten transparent packshots onto white instead of black.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  let quality: number = JPEG_QUALITIES[0];
  let blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  for (const next of JPEG_QUALITIES.slice(1)) {
    if (blob.size <= MAX_JPEG_BYTES) break;
    quality = next;
    blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  }
  return { blob, width, height, quality, sourceWidth, sourceHeight };
}
