import type { Lang } from '../i18n';

export interface CompressedImageResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  savingsPercent: number;
}

export interface CompressImageOptions {
  maxDimension?: number;
  targetMaxBytes?: number;
  maxInputBytes?: number;
  initialQuality?: number;
  minQuality?: number;
  lang?: Lang;
}

function resolveActiveLang(explicit?: Lang): Lang {
  if (explicit === 'ar' || explicit === 'en') return explicit;
  if (typeof document !== 'undefined' && document.documentElement.lang === 'en') return 'en';
  return 'ar';
}

export function formatFileSize(bytes: number, lang: Lang = 'ar'): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 KB';
  if (bytes < 1024) {
    return `${bytes} ${lang === 'ar' ? 'بايت' : 'B'}`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${Math.round(kb)} KB`;
  }
  return `${(kb / 1024).toFixed(2)} MB`;
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function decodeImageSource(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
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

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode image file.'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

async function detectPreferredOutputMime(canvas: HTMLCanvasElement): Promise<'image/webp' | 'image/jpeg'> {
  try {
    const probe = await canvasToBlob(canvas, 'image/webp', 0.8);
    if (probe && probe.type === 'image/webp' && probe.size > 0) {
      return 'image/webp';
    }
  } catch {
    // Fallback to JPEG
  }
  return 'image/jpeg';
}

/**
 * Compresses a customer-uploaded payment receipt / transfer screenshot in the browser
 * while preserving text & reference-number sharpness (ideal for InstaPay screenshots).
 * Accepts large phone photos up to 25MB and outputs a lightweight WebP/JPEG (~60KB-220KB).
 */
export async function compressTransferProofImage(
  file: File,
  options: CompressImageOptions = {}
): Promise<CompressedImageResult> {
  const {
    maxDimension = 1400,
    targetMaxBytes = 220 * 1024, // 220 KB target — crystal-clear text, ultra-lightweight
    maxInputBytes = 25 * 1024 * 1024, // Allow large mobile screenshots/photos up to 25MB
    initialQuality = 0.82,
    minQuality = 0.45,
  } = options;

  const activeLang = resolveActiveLang(options.lang);
  const isImageMime = file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name);
  if (!isImageMime) {
    throw new Error(
      activeLang === 'ar'
        ? 'يرجى اختيار ملف صورة صالح (JPG, PNG, WEBP).'
        : 'Please select a valid image file (JPG, PNG, WEBP).'
    );
  }
  if (file.size === 0) {
    throw new Error(activeLang === 'ar' ? 'ملف الصورة فارغ.' : 'The image file is empty.');
  }
  if (file.size > maxInputBytes) {
    throw new Error(
      activeLang === 'ar'
        ? 'حجم الصورة كبير جداً (الحد الأقصى 25 ميجابايت).'
        : 'Image file is too large (maximum 25 MB).'
    );
  }

  const source = await decodeImageSource(file);
  try {
    const srcW = Math.max(1, source.width);
    const srcH = Math.max(1, source.height);

    // Prepare initial scaled dimensions
    let currentMaxDim = maxDimension;
    const renderAtMaxDim = (limitDim: number) => {
      const scale = Math.min(1, limitDim / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context unavailable.');
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      // Crisp white background avoids black artifacts on transparent PNG screenshots
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      source.draw(ctx, targetW, targetH);
      return { canvas, width: targetW, height: targetH };
    };

    let { canvas, width, height } = renderAtMaxDim(currentMaxDim);
    const preferredMime = await detectPreferredOutputMime(canvas);
    const ext = preferredMime === 'image/webp' ? '.webp' : '.jpg';

    let bestBlob: Blob | null = null;
    let bestWidth = width;
    let bestHeight = height;

    // Step 1: Try quality ramp at primary resolution (preserves receipt sharpness)
    const qualitySteps = [initialQuality, 0.72, 0.62, 0.52, minQuality];
    for (const q of qualitySteps) {
      const blob = await canvasToBlob(canvas, preferredMime, q);
      if (!blob) continue;
      if (!bestBlob || blob.size < bestBlob.size) {
        bestBlob = blob;
        bestWidth = width;
        bestHeight = height;
      }
      if (blob.size <= targetMaxBytes) {
        break;
      }
    }

    // Step 2: If still above targetMaxBytes (e.g., dense 4K photo), gently scale down once more
    if (bestBlob && bestBlob.size > targetMaxBytes && Math.max(width, height) > 1050) {
      currentMaxDim = 1050;
      const smaller = renderAtMaxDim(currentMaxDim);
      canvas = smaller.canvas;
      width = smaller.width;
      height = smaller.height;

      for (const q of [0.74, 0.62, 0.52]) {
        const blob = await canvasToBlob(canvas, preferredMime, q);
        if (!blob) continue;
        if (blob.size < bestBlob.size) {
          bestBlob = blob;
          bestWidth = width;
          bestHeight = height;
        }
        if (blob.size <= targetMaxBytes) {
          break;
        }
      }
    }

    if (!bestBlob) {
      throw new Error(
        activeLang === 'ar'
          ? 'تعذر ضغط الصورة، يرجى المحاولة بصورة أخرى.'
          : 'Unable to compress the image. Please try another file.'
      );
    }

    // If original is already tiny and allowed MIME (JPG/PNG/WEBP) and smaller than re-encoded blob, keep original
    const serverAllowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const useOriginal =
      serverAllowedMimes.includes(file.type) &&
      file.size <= targetMaxBytes &&
      file.size <= bestBlob.size;

    const finalBlob = useOriginal ? file : bestBlob;
    const baseName = (file.name || 'instapay-proof').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'instapay-proof';
    const finalFile = useOriginal
      ? file
      : new File([finalBlob], `${baseName}${ext}`, {
          type: preferredMime,
          lastModified: Date.now(),
        });

    const savingsPercent =
      file.size > 0 ? Math.max(0, Math.round(((file.size - finalFile.size) / file.size) * 100)) : 0;

    return {
      file: finalFile,
      originalBytes: file.size,
      compressedBytes: finalFile.size,
      width: useOriginal ? srcW : bestWidth,
      height: useOriginal ? srcH : bestHeight,
      savingsPercent,
    };
  } finally {
    source.cleanup();
  }
}
