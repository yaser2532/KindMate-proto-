/**
 * Client-side image compression and EXIF/GPS stripping (`src/photo.ts`).
 *
 * Purpose:
 *   Validates raw photo size (<= 15 MB), normalizes orientation via
 *   `createImageBitmap`, resizes longest side <= 1280px, re-encodes as JPEG
 *   <= 400 KB through `<canvas>` (stripping EXIF/GPS metadata), and returns
 *   base64 data plus a revocable preview URL.
 *
 * Public exports:
 *   - CompressedPhoto, compressPhotoFile
 */

export interface CompressedPhoto {
  id: string;
  name: string;
  mime: 'image/jpeg';
  data: string; // base64 without data: prefix
  previewUrl: string;
  sizeBytes: number;
}

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_SIDE_PX = 1280;
const TARGET_MAX_BYTES = 400 * 1024; // 400 KB
const QUALITIES = [0.7, 0.62, 0.54, 0.46, 0.4];

async function decodeImageSource(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('IMAGE_DECODE_FAILED'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('CANVAS_EXPORT_FAILED'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const commaIdx = res.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('BASE64_FAILED'));
        return;
      }
      resolve(res.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('BASE64_FAILED'));
    reader.readAsDataURL(blob);
  });
}

export async function compressPhotoFile(file: File): Promise<CompressedPhoto> {
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('PHOTO_TOO_LARGE');
  }
  const mimeLower = (file.type || '').toLowerCase();
  if (mimeLower === 'image/svg+xml' || /\.svgz?$/i.test(file.name || '')) {
    throw new Error('PHOTO_DECODE_FAILED');
  }

  let decoded;
  try {
    decoded = await decodeImageSource(file);
  } catch {
    throw new Error('PHOTO_DECODE_FAILED');
  }

  try {
    if (!decoded.width || !decoded.height) {
      throw new Error('PHOTO_DECODE_FAILED');
    }

    const longest = Math.max(decoded.width, decoded.height);
    const scale = longest > MAX_SIDE_PX ? MAX_SIDE_PX / longest : 1;
    const targetW = Math.max(1, Math.round(decoded.width * scale));
    const targetH = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('PHOTO_DECODE_FAILED');
    }

    // White backdrop in case source PNG has transparency
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    decoded.draw(ctx, targetW, targetH);

    // Re-encoding to JPEG via canvas strips EXIF and GPS metadata
    let chosenBlob = await canvasToBlob(canvas, QUALITIES[0]);
    for (let i = 1; i < QUALITIES.length && chosenBlob.size > TARGET_MAX_BYTES; i++) {
      chosenBlob = await canvasToBlob(canvas, QUALITIES[i]);
    }

    const base64 = await blobToBase64(chosenBlob);
    const previewUrl = URL.createObjectURL(chosenBlob);
    const cleanedBase = (file.name || 'photo')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48);
    const safeName = `${cleanedBase || 'photo'}.jpg`;

    return {
      id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : String(Date.now() + Math.random()),
      name: safeName,
      mime: 'image/jpeg',
      data: base64,
      previewUrl,
      sizeBytes: chosenBlob.size,
    };
  } finally {
    decoded.cleanup();
  }
}
