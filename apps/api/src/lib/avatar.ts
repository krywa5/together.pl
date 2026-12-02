const MIME_SIGNATURES: Record<string, (bytes: Uint8Array) => boolean> = {
  'image/png': (b) =>
    b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/jpeg': (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) =>
    b.length > 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50, // WEBP
};

/**
 * Public, cache-busted URL of a user's avatar (or null when the user has no avatar).
 * The version parameter changes on every upload, so the image can be cached forever.
 */
export function buildAvatarUrl(userId: string, avatarUpdatedAt: string | null | undefined): string | null {
  if (!avatarUpdatedAt) return null;
  return `/api/v1/users/${encodeURIComponent(userId)}/avatar?v=${encodeURIComponent(avatarUpdatedAt)}`;
}

export interface DecodedAvatar {
  mimeType: string;
  bytes: Uint8Array;
}

/**
 * Decodes a `data:image/...;base64,...` URL and verifies that the bytes really match
 * the declared image type (prevents storing/serving disguised non-image content).
 */
export function decodeAvatarDataUrl(dataUrl: string): DecodedAvatar | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) return null;
  const mimeType = match[1]!;
  const base64 = match[2]!;

  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    return null;
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const isValid = MIME_SIGNATURES[mimeType]?.(bytes) ?? false;
  return isValid ? { mimeType, bytes } : null;
}
