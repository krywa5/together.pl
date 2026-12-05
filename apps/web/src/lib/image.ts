import { AVATAR_SIZE_PX } from '@together/shared';

const loadImage = (src: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Nie udało się odczytać obrazu.'));
    img.src = src;
  });
};

/**
 * Center-crops an image file to a square and scales it down to AVATAR_SIZE_PX,
 * returning a compact data URL (WebP when supported, JPEG otherwise).
 * Keeps uploads small (typically 10–40 KB), which fits comfortably in the free D1 tier.
 */
export const resizeImageToAvatarDataUrl = async (
  file: File,
  size: number = AVATAR_SIZE_PX,
): Promise<string> => {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Twoja przeglądarka nie obsługuje przetwarzania obrazów.');
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    const webp = canvas.toDataURL('image/webp', 0.85);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};
