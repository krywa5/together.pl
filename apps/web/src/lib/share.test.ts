import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareLink } from './share';

describe('shareLink', () => {
  const originalShare = navigator.share;
  const originalClipboard = navigator.clipboard;

  afterEach(() => {
    Object.defineProperty(navigator, 'share', {
      value: originalShare,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
      writable: true,
    });
  });

  it('uses native navigator.share when available', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
      writable: true,
    });

    const outcome = await shareLink({
      title: 'Kawa na mieście',
      text: 'Dołącz!',
      url: 'https://together.pl/meetings/1',
    });

    expect(outcome).toBe('shared');
    expect(shareMock).toHaveBeenCalledWith({
      title: 'Kawa na mieście',
      text: 'Dołącz!',
      url: 'https://together.pl/meetings/1',
    });
  });

  it('returns cancelled when user dismisses native share sheet', async () => {
    const shareMock = vi.fn().mockRejectedValue(new DOMException('Cancelled', 'AbortError'));
    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
      writable: true,
    });

    const outcome = await shareLink({
      title: 'Spacer',
      url: 'https://together.pl/meetings/2',
    });

    expect(outcome).toBe('cancelled');
  });

  it('falls back to clipboard when navigator.share is unavailable', async () => {
    Object.defineProperty(navigator, 'share', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
      writable: true,
    });

    const outcome = await shareLink({
      title: 'Planszówki',
      url: 'https://together.pl/meetings/3',
    });

    expect(outcome).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('https://together.pl/meetings/3');
  });
});
