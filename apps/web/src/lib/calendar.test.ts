import { describe, it, expect } from 'vitest';
import { buildGoogleCalendarUrl, buildIcsContent } from './calendar';

describe('lib/calendar', () => {
  const meeting = {
    id: 'm-99',
    title: 'Spacer po parku, kawa',
    description: 'Spotykamy się przy bramie.\nZabierz dobry humor!',
    locationName: 'Park Łazienkowski; Warszawa',
    startsAt: '2026-12-10T16:00:00.000Z',
    durationMinutes: 90,
  };
  const meetingUrl = 'https://together-pl.krywa5.workers.dev/meetings/m-99';

  it('builds a valid Google Calendar template URL with exact start and end dates', () => {
    const url = new URL(buildGoogleCalendarUrl(meeting, meetingUrl));
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe('Spacer po parku, kawa');
    expect(url.searchParams.get('dates')).toBe('20261210T160000Z/20261210T173000Z');
    expect(url.searchParams.get('location')).toBe('Park Łazienkowski; Warszawa');
    expect(url.searchParams.get('details')).toContain(meetingUrl);
  });

  it('builds an RFC 5545 compliant .ics payload with escaped fields and default 2h fallback', () => {
    const ics = buildIcsContent(
      { ...meeting, durationMinutes: null },
      meetingUrl,
      new Date('2026-12-05T12:00:00.000Z'),
    );

    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('UID:m-99@together.pl\r\n');
    expect(ics).toContain('DTSTART:20261210T160000Z\r\n');
    expect(ics).toContain('DTEND:20261210T180000Z\r\n');
    expect(ics).toContain('SUMMARY:Spacer po parku\\, kawa\r\n');
    expect(ics).toContain('LOCATION:Park Łazienkowski\\; Warszawa\r\n');
    expect(ics).toContain('URL:https://together-pl.krywa5.workers.dev/meetings/m-99\r\n');
    expect(ics).toContain('END:VCALENDAR\r\n');
  });
});
