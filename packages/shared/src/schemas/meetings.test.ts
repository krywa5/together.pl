import { describe, it, expect } from 'vitest';
import {
  createMeetingSchema,
  formatAgeRange,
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

  it('formats and validates optional meeting age ranges', () => {
    expect(formatAgeRange(null, null)).toBeNull();
    expect(formatAgeRange(18, 25)).toBe('18–25 lat');
    expect(formatAgeRange(30, null)).toBe('30+ lat');
    expect(formatAgeRange(null, 28)).toBe('do 28 lat');

    const invalid = createMeetingSchema.safeParse({
      title: 'Kawa na mieście',
      mode: 'NOW',
      lat: 52.23,
      lng: 21.01,
      locationName: 'Centrum',
      ageMin: 30,
      ageMax: 20,
    });
    expect(invalid.success).toBe(false);

    const valid = createMeetingSchema.safeParse({
      title: 'Kawa na mieście',
      mode: 'NOW',
      lat: 52.23,
      lng: 21.01,
      locationName: 'Centrum',
      ageMin: 20,
      ageMax: 30,
    });
    expect(valid.success).toBe(true);
  });
});
