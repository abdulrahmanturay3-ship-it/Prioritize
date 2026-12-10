const MAX_INPUT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB source limit before client resize
const TARGET_SIZE_PX = 192;
const MAX_DATA_URL_LENGTH = 54_000;

/**
 * Reads a user-selected image file, center-crops it to a square 192x192 avatar,
 * and compresses it to a lightweight WebP/JPEG data URL safe for PostgreSQL & localStorage.
 */
export async function processAvatarImageFile(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }
  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error('Image is too large. Please pick a photo under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    el.src = rawDataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE_PX;
  canvas.height = TARGET_SIZE_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not available in this browser.');
  }

  // Center-crop to square
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const cropSize = Math.min(srcW, srcH);
  const sx = Math.max(0, Math.floor((srcW - cropSize) / 2));
  const sy = Math.max(0, Math.floor((srcH - cropSize) / 2));

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, TARGET_SIZE_PX, TARGET_SIZE_PX);

  // Try WebP first, fall back to JPEG at decreasing quality until well within size limit
  const formats: Array<{ mime: string; qualities: number[] }> = [
    { mime: 'image/webp', qualities: [0.84, 0.72, 0.6] },
    { mime: 'image/jpeg', qualities: [0.82, 0.7, 0.56] },
  ];

  for (const { mime, qualities } of formats) {
    for (const q of qualities) {
      const encoded = canvas.toDataURL(mime, q);
      if (
        encoded.startsWith(`data:${mime};base64,`) &&
        encoded.length <= MAX_DATA_URL_LENGTH
      ) {
        return encoded;
      }
    }
  }

  throw new Error('Could not compress this image small enough. Try a simpler photo.');
}
