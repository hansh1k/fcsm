export type UploadImageMode = 'portrait' | 'news' | 'kit-png';

const MAX_DATA_URL_LENGTH = 420_000;
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Не удалось прочитать изображение. Выберите файл JPG, PNG или WebP.'));
    };
    img.src = objectUrl;
  });
}

function drawScaled(
  img: HTMLImageElement,
  maxSide: number,
  preserveAlpha: boolean
): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Не удалось инициализировать обработку изображения в браузере.');
  }

  if (!preserveAlpha) {
    ctx.fillStyle = '#0c0b0b';
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

/**
 * Compresses and resizes a user-selected image file directly in the browser so it
 * renders crisply on the portal and stays comfortably inside Firestore document limits.
 * - `portrait` & `news`: optimized JPEG
 * - `kit-png`: transparent PNG for the 3D kit ring
 */
export async function processImageFileForUpload(
  file: File,
  mode: UploadImageMode
): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Поддерживаются только изображения форматов PNG, JPG и WebP.');
  }

  const img = await loadImageElement(file);

  if (mode === 'kit-png') {
    const candidateSizes = [680, 560, 460, 380, 320];
    for (const maxSide of candidateSizes) {
      const canvas = drawScaled(img, maxSide, true);
      const dataUrl = canvas.toDataURL('image/png');
      if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
    // Final fallback: WebP with alpha transparency preserved
    const fallbackCanvas = drawScaled(img, 560, true);
    const webpUrl = fallbackCanvas.toDataURL('image/webp', 0.84);
    if (webpUrl.length <= MAX_DATA_URL_LENGTH) {
      return webpUrl;
    }
    throw new Error(
      'Изображение формы слишком детализировано для прозрачного PNG. Попробуйте PNG с меньшим размером.'
    );
  }

  const startMaxSide = mode === 'news' ? 960 : 720;
  const sizeSteps = [startMaxSide, Math.round(startMaxSide * 0.78), 520];
  const qualitySteps = [0.82, 0.72, 0.62, 0.52];

  for (const maxSide of sizeSteps) {
    const canvas = drawScaled(img, maxSide, false);
    for (const quality of qualitySteps) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
  }

  throw new Error('Файл изображения слишком большой даже после сжатия. Попробуйте другое фото.');
}
