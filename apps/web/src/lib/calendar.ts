import { getMeetingEndsAt, type MeetingSummary } from '@together/shared';

const formatCalendarUtc = (date: Date): string => {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
};

const escapeIcsText = (value: string): string => {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
};

export const buildGoogleCalendarUrl = (
  meeting: Pick<
    MeetingSummary,
    'title' | 'description' | 'locationName' | 'startsAt' | 'durationMinutes'
  >,
  meetingUrl: string,
): string => {
  const start = new Date(meeting.startsAt);
  const end = getMeetingEndsAt(meeting);
  const details = [meeting.description, `Szczegóły spotkania: ${meetingUrl}`]
    .filter(Boolean)
    .join('\n\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: meeting.title,
    dates: `${formatCalendarUtc(start)}/${formatCalendarUtc(end)}`,
    location: meeting.locationName,
    details,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

export const buildIcsContent = (
  meeting: Pick<
    MeetingSummary,
    'id' | 'title' | 'description' | 'locationName' | 'startsAt' | 'durationMinutes'
  >,
  meetingUrl: string,
  now: Date = new Date(),
): string => {
  const start = new Date(meeting.startsAt);
  const end = getMeetingEndsAt(meeting);
  const details = [meeting.description, `Szczegóły: ${meetingUrl}`]
    .filter(Boolean)
    .join('\n\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//together.pl//Spotkania//PL',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${meeting.id}@together.pl`,
    `DTSTAMP:${formatCalendarUtc(now)}`,
    `DTSTART:${formatCalendarUtc(start)}`,
    `DTEND:${formatCalendarUtc(end)}`,
    `SUMMARY:${escapeIcsText(meeting.title)}`,
    `LOCATION:${escapeIcsText(meeting.locationName)}`,
    `DESCRIPTION:${escapeIcsText(details)}`,
    `URL:${meetingUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
};

export const downloadIcsFile = (
  meeting: Pick<
    MeetingSummary,
    'id' | 'title' | 'description' | 'locationName' | 'startsAt' | 'durationMinutes'
  >,
  meetingUrl: string,
): void => {
  const content = buildIcsContent(meeting, meetingUrl);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = meeting.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

  const link = document.createElement('a');
  link.href = url;
  link.download = `together-${slug || 'spotkanie'}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
