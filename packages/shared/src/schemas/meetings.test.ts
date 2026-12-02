import { describe, it, expect } from 'vitest';
import {
  formatDurationMinutes,
  isMeetingArchived,
} from './meetings.js';

describe('schemas/meetings time & archive helpers', () => {
  const now = new Date('2026-12-02T15:00:00.000Z');

  it('treats ongoing meeting (started 30 min ago, duration 90 min) as active', () => {
    expect(
      isMeetingArchived(
        { startsAt: '2026-12-02T14:30:00.000Z', durationMinutes: 90 },
        now,
      ),
    ).toBe(false);
  });

  it('treats ended meeting (started 2h ago, duration 60 min) as archived', () => {
    expect(
      isMeetingArchived(
        { startsAt: '2026-12-02T13:00:00.000Z', durationMinutes: 60 },
        now,
      ),
    ).toBe(true);
  });

  it('uses default 2h window when durationMinutes is null', () => {
    expect(
      isMeetingArchived(
        { startsAt: '2026-12-02T13:30:00.000Z', durationMinutes: null },
        now,
      ),
    ).toBe(false);
    expect(
      isMeetingArchived(
        { startsAt: '2026-12-02T12:59:00.000Z', durationMinutes: null },
        now,
      ),
    ).toBe(true);
  });

  it('treats future meetings as active', () => {
    expect(
      isMeetingArchived(
        { startsAt: '2026-12-03T10:00:00.000Z', durationMinutes: 30 },
        now,
      ),
    ).toBe(false);
  });

  it('formats Polish durations cleanly', () => {
    expect(formatDurationMinutes(15)).toBe('15 min');
    expect(formatDurationMinutes(60)).toBe('1 godz.');
    expect(formatDurationMinutes(90)).toBe('1 godz. 30 min');
    expect(formatDurationMinutes(1440)).toBe('24 godz.');
  });
});
