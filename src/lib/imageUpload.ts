const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_RAW_BYTES = 8 * 1024 * 1024; // 8 MB raw file input ceiling before compression
const TARGET_SIZE = 256;

/**
 * Validates, center-crops to square, and compresses an uploaded profile photo
 * into a lightweight JPEG data URL suitable for fast mobile/database storage.
 */
export async function compressProfilePhoto(file: File): Promise<string> {
  if (!ALLOWED_MIME.has(file.type.toLowerCase())) {
    throw new Error('Please choose a JPG, PNG, or WebP photo.');
  }
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('Photo must be smaller than 8 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (side < 1) {
      throw new Error('Invalid image dimensions.');
    }
    const sx = Math.floor(((img.naturalWidth || img.width) - side) / 2);
    const sy = Math.floor(((img.naturalHeight || img.height) - side) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = TARGET_SIZE;
    canvas.height = TARGET_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is unavailable in this browser.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (dataUrl.length > 240_000) {
      return canvas.toDataURL('image/jpeg', 0.65);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function normalizeMobileInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const digitsOnly = trimmed.replace(/[^\d+]/g, '');
  // If user enters a 10-digit Indian mobile number without country code, prefix +91
  if (/^\d{10}$/.test(digitsOnly)) {
    return `+91${digitsOnly}`;
  }
  return digitsOnly;
}

export function isValidMobileNumber(raw: string): boolean {
  const normalized = normalizeMobileInput(raw);
  if (!normalized) return true; // optional field
  return /^\+?[1-9]\d{7,14}$/.test(normalized);
}
