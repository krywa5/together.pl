import { formatDistanceKm, formatDurationMinutes } from '@together/shared';
import type { AppDb } from '../db/index.js';
import { emailLogs } from '../db/schema.js';
import type { Env } from '../types.js';

export type EmailKind =
  | 'NEARBY_MEETING'
  | 'PARTICIPANT_JOINED'
  | 'PARTICIPANT_LEFT'
  | 'MEETING_UPDATED'
  | 'MEETING_CANCELLED'
  | 'NEW_COMMENT'
  | 'MEETING_REMINDER'
  | 'WAITLIST_SPOT_OPEN'
  | 'CONTENT_REPORTED'
  | 'EMAIL_VERIFICATION'
  | 'PASSWORD_RESET';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  kind: EmailKind;
}

export interface EmailService {
  send(message: EmailMessage): Promise<void>;
}

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDatePl(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Europe/Warsaw',
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export function buildNearbyMeetingEmail(params: {
  recipientEmail: string;
  recipientName: string;
  creatorName: string;
  meetingId: string;
  title: string;
  description: string;
  locationName: string;
  mode: 'NOW' | 'SCHEDULED';
  startsAt: string;
  durationMinutes?: number | null;
  distanceKm: number;
  appUrl: string;
}): EmailMessage {
  const distanceLabel = formatDistanceKm(params.distanceKm);
  const timingLabel =
    params.mode === 'NOW'
      ? 'Już tam jest i szuka towarzystwa!'
      : `Termin: ${formatDatePl(params.startsAt)}`;
  const durationLabel =
    params.durationMinutes ? formatDurationMinutes(params.durationMinutes) : null;
  const meetingUrl = `${params.appUrl.replace(/\/$/, '')}/meetings/${params.meetingId}`;

  const subject = `[together.pl] Nowe spotkanie ${distanceLabel} od Ciebie: ${params.title}`;
  const text = [
    `Cześć ${params.recipientName}!`,
    '',
    `${params.creatorName} właśnie dodał(a) nowe spotkanie w Twojej okolicy (${distanceLabel} od Twojej lokalizacji):`,
    '',
    `Spotkanie: ${params.title}`,
    `Miejsce: ${params.locationName}`,
    timingLabel,
    durationLabel ? `Czas trwania: ${durationLabel}` : '',
    params.description ? `Opis: ${params.description}` : '',
    '',
    `Zobacz szczegóły i zaakceptuj lub odrzuć zaproszenie:`,
    meetingUrl,
    '',
    '— zespół together.pl',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #0d9488; margin-bottom: 8px;">Nowe spotkanie w Twojej okolicy</h2>
      <p>Cześć <strong>${escapeHtml(params.recipientName)}</strong>!</p>
      <p>
        <strong>${escapeHtml(params.creatorName)}</strong> właśnie utworzył(a) spotkanie w odległości
        <strong>${escapeHtml(distanceLabel)}</strong> od Ciebie:
      </p>
      <div style="background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 10px; padding: 16px; margin: 16px 0;">
        <h3 style="margin: 0 0 8px 0; color: #115e59;">${escapeHtml(params.title)}</h3>
        <p style="margin: 4px 0;"><strong>Miejsce:</strong> ${escapeHtml(params.locationName)}</p>
        <p style="margin: 4px 0;"><strong>Kiedy:</strong> ${escapeHtml(timingLabel)}</p>
        ${durationLabel ? `<p style="margin: 4px 0;"><strong>Czas trwania:</strong> ${escapeHtml(durationLabel)}</p>` : ''}
        ${params.description ? `<p style="margin: 8px 0 0 0;">${escapeHtml(params.description)}</p>` : ''}
      </div>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(meetingUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Zobacz spotkanie i odpowiedz
        </a>
      </p>
      <p style="font-size: 12px; color: #6b7280;">
        Otrzymujesz tę wiadomość, ponieważ masz włączone powiadomienia o spotkaniach w okolicy w together.pl.
      </p>
    </div>
  `.trim();

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
    kind: 'NEARBY_MEETING',
  };
}

export function buildParticipantJoinedEmail(params: {
  creatorEmail: string;
  creatorName: string;
  participantName: string;
  meetingId: string;
  title: string;
  locationName: string;
  acceptedCount: number;
  maxParticipants: number | null;
  appUrl: string;
}): EmailMessage {
  const meetingUrl = `${params.appUrl.replace(/\/$/, '')}/meetings/${params.meetingId}`;
  const capacityText = params.maxParticipants
    ? `${params.acceptedCount}/${params.maxParticipants}`
    : `${params.acceptedCount}`;

  const subject = `[together.pl] ${params.participantName} dołączył(a) do spotkania „${params.title}”!`;
  const text = [
    `Cześć ${params.creatorName}!`,
    '',
    `Świetna wiadomość — ${params.participantName} zaakceptował(a) Twoje spotkanie „${params.title}” (${params.locationName}).`,
    `Aktualna liczba uczestników: ${capacityText}.`,
    '',
    `Zobacz szczegóły spotkania:`,
    meetingUrl,
    '',
    '— zespół together.pl',
  ].join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #0d9488; margin-bottom: 8px;">Ktoś dołączył do Twojego spotkania!</h2>
      <p>Cześć <strong>${escapeHtml(params.creatorName)}</strong>!</p>
      <p>
        <strong>${escapeHtml(params.participantName)}</strong> właśnie zaakceptował(a) Twoje spotkanie
        <strong>„${escapeHtml(params.title)}”</strong> (${escapeHtml(params.locationName)}).
      </p>
      <p>Aktualna liczba uczestników: <strong>${escapeHtml(capacityText)}</strong>.</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(meetingUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Otwórz spotkanie w together.pl
        </a>
      </p>
    </div>
  `.trim();

  return {
    to: params.creatorEmail,
    subject,
    text,
    html,
    kind: 'PARTICIPANT_JOINED',
  };
}

export function buildParticipantLeftEmail(params: {
  creatorEmail: string;
  creatorName: string;
  participantName: string;
  meetingId: string;
  title: string;
  locationName: string;
  acceptedCount: number;
  maxParticipants: number | null;
  appUrl: string;
}): EmailMessage {
  const meetingUrl = `${params.appUrl.replace(/\/$/, '')}/meetings/${params.meetingId}`;
  const capacityText = params.maxParticipants
    ? `${params.acceptedCount}/${params.maxParticipants}`
    : `${params.acceptedCount}`;

  const subject = `[together.pl] ${params.participantName} wypisał(a) się ze spotkania „${params.title}”`;
  const text = [
    `Cześć ${params.creatorName}!`,
    '',
    `${params.participantName} zrezygnował(a) z udziału w Twoim spotkaniu „${params.title}” (${params.locationName}).`,
    `Aktualna liczba uczestników: ${capacityText}.`,
    '',
    `Zobacz spotkanie:`,
    meetingUrl,
    '',
    '— zespół together.pl',
  ].join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #0d9488; margin-bottom: 8px;">Zmiana na liście uczestników</h2>
      <p>Cześć <strong>${escapeHtml(params.creatorName)}</strong>!</p>
      <p>
        <strong>${escapeHtml(params.participantName)}</strong> wypisał(a) się z Twojego spotkania
        <strong>„${escapeHtml(params.title)}”</strong> (${escapeHtml(params.locationName)}).
      </p>
      <p>Aktualna liczba uczestników: <strong>${escapeHtml(capacityText)}</strong>.</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(meetingUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Otwórz spotkanie w together.pl
        </a>
      </p>
    </div>
  `.trim();

  return {
    to: params.creatorEmail,
    subject,
    text,
    html,
    kind: 'PARTICIPANT_LEFT',
  };
}

export function buildMeetingUpdatedEmail(params: {
  recipientEmail: string;
  recipientName: string;
  creatorName: string;
  meetingId: string;
  title: string;
  description: string;
  locationName: string;
  mode: 'NOW' | 'SCHEDULED';
  startsAt: string;
  durationMinutes?: number | null;
  appUrl: string;
}): EmailMessage {
  const timingLabel =
    params.mode === 'NOW'
      ? 'Już tam jest i szuka towarzystwa!'
      : `Termin: ${formatDatePl(params.startsAt)}`;
  const durationLabel =
    params.durationMinutes ? formatDurationMinutes(params.durationMinutes) : null;
  const meetingUrl = `${params.appUrl.replace(/\/$/, '')}/meetings/${params.meetingId}`;

  const subject = `[together.pl] Zaktualizowano spotkanie „${params.title}”`;
  const text = [
    `Cześć ${params.recipientName}!`,
    '',
    `${params.creatorName} zaktualizował(a) szczegóły spotkania, do którego dołączyłeś(aś):`,
    '',
    `Spotkanie: ${params.title}`,
    `Miejsce: ${params.locationName}`,
    timingLabel,
    durationLabel ? `Czas trwania: ${durationLabel}` : '',
    params.description ? `Opis: ${params.description}` : '',
    '',
    `Sprawdź aktualne szczegóły:`,
    meetingUrl,
    '',
    '— zespół together.pl',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #0d9488; margin-bottom: 8px;">Zmiana szczegółów spotkania</h2>
      <p>Cześć <strong>${escapeHtml(params.recipientName)}</strong>!</p>
      <p>
        <strong>${escapeHtml(params.creatorName)}</strong> zaktualizował(a) spotkanie, na które jesteś zapisany(a):
      </p>
      <div style="background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 10px; padding: 16px; margin: 16px 0;">
        <h3 style="margin: 0 0 8px 0; color: #115e59;">${escapeHtml(params.title)}</h3>
        <p style="margin: 4px 0;"><strong>Miejsce:</strong> ${escapeHtml(params.locationName)}</p>
        <p style="margin: 4px 0;"><strong>Kiedy:</strong> ${escapeHtml(timingLabel)}</p>
        ${durationLabel ? `<p style="margin: 4px 0;"><strong>Czas trwania:</strong> ${escapeHtml(durationLabel)}</p>` : ''}
        ${params.description ? `<p style="margin: 8px 0 0 0;">${escapeHtml(params.description)}</p>` : ''}
      </div>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(meetingUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Zobacz zaktualizowane spotkanie
        </a>
      </p>
    </div>
  `.trim();

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
    kind: 'MEETING_UPDATED',
  };
}

export function buildMeetingCancelledEmail(params: {
  recipientEmail: string;
  recipientName: string;
  creatorName: string;
  title: string;
  locationName: string;
  mode: 'NOW' | 'SCHEDULED';
  startsAt: string;
  appUrl: string;
}): EmailMessage {
  const exploreUrl = params.appUrl.replace(/\/$/, '');
  const timingLabel =
    params.mode === 'NOW'
      ? 'Spotkanie „Już tu jestem”'
      : `Termin: ${formatDatePl(params.startsAt)}`;
  const subject = `[together.pl] Spotkanie „${params.title}” zostało anulowane`;
  const text = [
    `Cześć ${params.recipientName}!`,
    '',
    `${params.creatorName} anulował(a) spotkanie „${params.title}” (${params.locationName}, ${timingLabel}).`,
    '',
    `Możesz poszukać innych spotkań w swojej okolicy:`,
    exploreUrl,
    '',
    '— zespół together.pl',
  ].join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #dc2626; margin-bottom: 8px;">Spotkanie zostało anulowane</h2>
      <p>Cześć <strong>${escapeHtml(params.recipientName)}</strong>!</p>
      <p>
        <strong>${escapeHtml(params.creatorName)}</strong> anulował(a) spotkanie, na które byłeś(aś) zapisany(a):
      </p>
      <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 16px; margin: 16px 0;">
        <h3 style="margin: 0 0 8px 0; color: #991b1b;">${escapeHtml(params.title)}</h3>
        <p style="margin: 4px 0;"><strong>Miejsce:</strong> ${escapeHtml(params.locationName)}</p>
        <p style="margin: 4px 0;"><strong>Kiedy:</strong> ${escapeHtml(timingLabel)}</p>
      </div>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(exploreUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Znajdź inne spotkania w okolicy
        </a>
      </p>
    </div>
  `.trim();

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
    kind: 'MEETING_CANCELLED',
  };
}

export function buildNewCommentEmail(params: {
  recipientEmail: string;
  recipientName: string;
  authorName: string;
  meetingId: string;
  title: string;
  content: string;
  appUrl: string;
}): EmailMessage {
  const meetingUrl = `${params.appUrl.replace(/\/$/, '')}/meetings/${params.meetingId}`;
  const preview =
    params.content.length > 240 ? `${params.content.slice(0, 240)}…` : params.content;
  const subject = `[together.pl] Nowy komentarz pod spotkaniem „${params.title}”`;
  const text = [
    `Cześć ${params.recipientName}!`,
    '',
    `${params.authorName} dodał(a) nowy komentarz pod spotkaniem „${params.title}”:`,
    '',
    `„${preview}”`,
    '',
    `Zobacz dyskusję i odpowiedz:`,
    meetingUrl,
    '',
    '— zespół together.pl',
  ].join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #0d9488; margin-bottom: 8px;">Nowy komentarz pod spotkaniem</h2>
      <p>Cześć <strong>${escapeHtml(params.recipientName)}</strong>!</p>
      <p>
        <strong>${escapeHtml(params.authorName)}</strong> napisał(a) pod spotkaniem
        <strong>„${escapeHtml(params.title)}”</strong>:
      </p>
      <blockquote style="background: #f0fdfa; border-left: 4px solid #0d9488; padding: 12px 16px; margin: 16px 0; border-radius: 6px;">
        ${escapeHtml(preview)}
      </blockquote>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(meetingUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Otwórz spotkanie i odpowiedz
        </a>
      </p>
    </div>
  `.trim();

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
    kind: 'NEW_COMMENT',
  };
}

export function buildMeetingReminderEmail(params: {
  recipientEmail: string;
  recipientName: string;
  meetingId: string;
  title: string;
  locationName: string;
  startsAt: string;
  appUrl: string;
}): EmailMessage {
  const meetingUrl = `${params.appUrl.replace(/\/$/, '')}/meetings/${params.meetingId}`;
  const formattedStart = formatDatePl(params.startsAt);
  const subject = `[together.pl] Przypomnienie: „${params.title}” już za chwilę!`;
  const text = [
    `Cześć ${params.recipientName}!`,
    '',
    `Przypominamy, że spotkanie „${params.title}” zaczyna się wkrótce (${formattedStart}).`,
    `Miejsce: ${params.locationName}`,
    '',
    `Otwórz szczegóły spotkania i daj znać pozostałym, czy już idziesz:`,
    meetingUrl,
    '',
    '— zespół together.pl',
  ].join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #0d9488; margin-bottom: 8px;">Spotkanie zaczyna się wkrótce!</h2>
      <p>Cześć <strong>${escapeHtml(params.recipientName)}</strong>!</p>
      <p>
        Przypominamy o nadchodzącym spotkaniu <strong>„${escapeHtml(params.title)}”</strong>:
      </p>
      <div style="background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 10px; padding: 16px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Kiedy:</strong> ${escapeHtml(formattedStart)}</p>
        <p style="margin: 4px 0;"><strong>Miejsce:</strong> ${escapeHtml(params.locationName)}</p>
      </div>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(meetingUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Otwórz spotkanie w together.pl
        </a>
      </p>
    </div>
  `.trim();

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
    kind: 'MEETING_REMINDER',
  };
}

export function buildWaitlistSpotOpenEmail(params: {
  recipientEmail: string;
  recipientName: string;
  meetingId: string;
  title: string;
  locationName: string;
  appUrl: string;
}): EmailMessage {
  const meetingUrl = `${params.appUrl.replace(/\/$/, '')}/meetings/${params.meetingId}`;
  const subject = `[together.pl] Zwolniło się miejsce na spotkaniu „${params.title}”!`;
  const text = [
    `Cześć ${params.recipientName}!`,
    '',
    `Dobra wiadomość — zwolniło się miejsce na spotkaniu „${params.title}” (${params.locationName}), na którego liście rezerwowej jesteś.`,
    '',
    `Wejdź na stronę spotkania i dołącz, zanim ktoś inny zajmie miejsce:`,
    meetingUrl,
    '',
    '— zespół together.pl',
  ].join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #0d9488; margin-bottom: 8px;">Zwolniło się miejsce na spotkaniu!</h2>
      <p>Cześć <strong>${escapeHtml(params.recipientName)}</strong>!</p>
      <p>
        Zwolniło się miejsce na spotkaniu <strong>„${escapeHtml(params.title)}”</strong> (${escapeHtml(params.locationName)}).
      </p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(meetingUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Dołącz do spotkania teraz
        </a>
      </p>
    </div>
  `.trim();

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
    kind: 'WAITLIST_SPOT_OPEN',
  };
}

export function buildContentReportedEmail(params: {
  adminEmail: string;
  reporterName: string;
  reporterEmail: string;
  targetType: 'MEETING' | 'COMMENT' | 'USER';
  targetId: string;
  targetSummary: string | null;
  reason: string;
  details: string;
  appUrl: string;
}): EmailMessage {
  const reportsUrl = `${params.appUrl.replace(/\/$/, '')}/admin/reports`;
  const typeLabels: Record<'MEETING' | 'COMMENT' | 'USER', string> = {
    MEETING: 'Spotkanie',
    COMMENT: 'Komentarz',
    USER: 'Użytkownik',
  };
  const typeLabel = typeLabels[params.targetType];
  const subject = `[together.pl][ZGŁOSZENIE] ${typeLabel}: ${params.reason}`;
  const text = [
    'Nowe zgłoszenie w aplikacji together.pl:',
    '',
    `Typ: ${typeLabel} (ID: ${params.targetId})`,
    params.targetSummary ? `Dotyczy: ${params.targetSummary}` : '',
    `Powód: ${params.reason}`,
    params.details ? `Opis: ${params.details}` : 'Opis: (brak)',
    `Zgłaszający: ${params.reporterName} (${params.reporterEmail})`,
    '',
    `Otwórz panel zgłoszeń administratora:`,
    reportsUrl,
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #dc2626; margin-bottom: 8px;">Nowe zgłoszenie naruszenia</h2>
      <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 16px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Typ:</strong> ${escapeHtml(typeLabel)} (<code>${escapeHtml(params.targetId)}</code>)</p>
        ${params.targetSummary ? `<p style="margin: 4px 0;"><strong>Dotyczy:</strong> ${escapeHtml(params.targetSummary)}</p>` : ''}
        <p style="margin: 4px 0;"><strong>Powód:</strong> ${escapeHtml(params.reason)}</p>
        <p style="margin: 4px 0;"><strong>Opis:</strong> ${escapeHtml(params.details || '(brak)')}</p>
        <p style="margin: 4px 0;"><strong>Zgłaszający:</strong> ${escapeHtml(params.reporterName)} (${escapeHtml(params.reporterEmail)})</p>
      </div>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(reportsUrl)}" style="background: #dc2626; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Otwórz panel zgłoszeń
        </a>
      </p>
    </div>
  `.trim();

  return {
    to: params.adminEmail,
    subject,
    text,
    html,
    kind: 'CONTENT_REPORTED',
  };
}

export function buildEmailVerificationEmail(params: {
  recipientEmail: string;
  recipientName: string;
  token: string;
  appUrl: string;
}): EmailMessage {
  const verifyUrl = `${params.appUrl.replace(/\/$/, '')}/verify-email?token=${encodeURIComponent(params.token)}`;
  const subject = '[together.pl] Potwierdź swój adres e-mail';
  const text = [
    `Cześć ${params.recipientName}!`,
    '',
    'Dziękujemy za rejestrację w together.pl. Kliknij poniższy link, aby potwierdzić swój adres e-mail (ważny 24 godziny):',
    verifyUrl,
    '',
    'Jeśli to nie Ty zakładałeś(aś) konto, po prostu zignoruj tę wiadomość.',
    '',
    '— zespół together.pl',
  ].join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #0d9488; margin-bottom: 8px;">Potwierdź swój adres e-mail</h2>
      <p>Cześć <strong>${escapeHtml(params.recipientName)}</strong>!</p>
      <p>Kliknij przycisk poniżej, aby zweryfikować swoje konto w <strong>together.pl</strong> (link jest ważny 24 godziny):</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(verifyUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Potwierdź adres e-mail
        </a>
      </p>
      <p style="font-size: 12px; color: #6b7280;">Jeśli to nie Ty zakładałeś(aś) konto, zignoruj tę wiadomość.</p>
    </div>
  `.trim();

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
    kind: 'EMAIL_VERIFICATION',
  };
}

export function buildPasswordResetEmail(params: {
  recipientEmail: string;
  recipientName: string;
  token: string;
  appUrl: string;
}): EmailMessage {
  const resetUrl = `${params.appUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(params.token)}`;
  const subject = '[together.pl] Resetowanie hasła';
  const text = [
    `Cześć ${params.recipientName}!`,
    '',
    'Otrzymaliśmy prośbę o zresetowanie hasła do Twojego konta w together.pl.',
    'Kliknij poniższy link, aby ustawić nowe hasło (ważny 1 godzinę):',
    resetUrl,
    '',
    'Jeśli to nie Ty prosiłeś(aś) o zmianę hasła, zignoruj tę wiadomość — Twoje obecne hasło pozostaje bezpieczne.',
    '',
    '— zespół together.pl',
  ].join('\n');

  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937;">
      <h2 style="color: #0d9488; margin-bottom: 8px;">Resetowanie hasła</h2>
      <p>Cześć <strong>${escapeHtml(params.recipientName)}</strong>!</p>
      <p>Kliknij przycisk poniżej, aby ustawić nowe hasło do konta w <strong>together.pl</strong> (link jest ważny 1 godzinę):</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(resetUrl)}" style="background: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          Ustaw nowe hasło
        </a>
      </p>
      <p style="font-size: 12px; color: #6b7280;">Jeśli nie prosiłeś(aś) o reset hasła, możesz bezpiecznie zignorować tę wiadomość.</p>
    </div>
  `.trim();

  return {
    to: params.recipientEmail,
    subject,
    text,
    html,
    kind: 'PASSWORD_RESET',
  };
}

export class DevEmailService implements EmailService {
  constructor(private readonly db: AppDb) {}

  async send(message: EmailMessage): Promise<void> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    await this.db.insert(emailLogs).values({
      id,
      toEmail: message.to,
      subject: message.subject,
      bodyText: message.text,
      kind: message.kind,
      status: 'LOGGED',
      error: null,
      createdAt,
    });

    console.info(`[together.pl][DEV EMAIL] To: ${message.to} | Subject: ${message.subject}`);
  }
}

export class GmailSmtpEmailService implements EmailService {
  constructor(
    private readonly db: AppDb,
    private readonly config: {
      user: string;
      appPass: string;
      fromName: string;
    },
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    try {
      const { WorkerMailer } = await import('worker-mailer');
      await WorkerMailer.send(
        {
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          authType: 'plain',
          credentials: {
            username: this.config.user.trim(),
            password: this.config.appPass.replace(/\s+/g, ''),
          },
          socketTimeoutMs: 15_000,
          responseTimeoutMs: 15_000,
        },
        {
          from: {
            name: this.config.fromName,
            email: this.config.user.trim(),
          },
          to: message.to,
          subject: message.subject,
          text: message.text,
          html: message.html,
        },
      );

      await this.db.insert(emailLogs).values({
        id,
        toEmail: message.to,
        subject: message.subject,
        bodyText: message.text,
        kind: message.kind,
        status: 'SENT',
        error: null,
        createdAt,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      await this.db.insert(emailLogs).values({
        id,
        toEmail: message.to,
        subject: message.subject,
        bodyText: message.text,
        kind: message.kind,
        status: 'FAILED',
        error: errorMessage,
        createdAt,
      });
      console.error(`[together.pl][SMTP ERROR] Failed to send to ${message.to}:`, errorMessage);
    }
  }
}

function isLocalhostUrl(urlStr?: string): boolean {
  if (!urlStr) return false;
  try {
    const { hostname } = new URL(urlStr);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

export function createEmailService(env: Env, db: AppDb, requestUrl?: string): EmailService {
  // Never send real emails in local development (even if Gmail secrets exist in .dev.vars)
  if (isLocalhostUrl(requestUrl) || isLocalhostUrl(env.APP_URL)) {
    return new DevEmailService(db);
  }

  if (
    env.EMAIL_PROVIDER === 'gmail-smtp' &&
    env.GMAIL_USER?.trim() &&
    env.GMAIL_APP_PASS?.trim()
  ) {
    return new GmailSmtpEmailService(db, {
      user: env.GMAIL_USER.trim(),
      appPass: env.GMAIL_APP_PASS,
      fromName: env.GMAIL_FROM_NAME || 'together.pl',
    });
  }
  return new DevEmailService(db);
}
