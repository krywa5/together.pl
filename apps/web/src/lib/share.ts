export interface ShareLinkPayload {
  title: string;
  text?: string;
  url: string;
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export const canUseNativeShare = (): boolean => {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
};

export const shareLink = async (payload: ShareLinkPayload): Promise<ShareOutcome> => {
  if (canUseNativeShare()) {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to clipboard fallback if native share fails
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(payload.url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }

  return 'failed';
};
