import nodemailer from 'nodemailer';
import { formatDistanceKm, formatDurationMinutes } from '@together/shared';
import type { AppDb } from '../db/index.js';
import { emailLogs } from '../db/schema.js';
import type { Env } from '../types.js';

export type EmailKind =
  | 'NEARBY_MEETING'
  | 'PARTICIPANT_JOINED'
  | 'PARTICIPANT_LEFT'
  | 'MEETING_UPDATED';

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

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: this.config.user,
        pass: this.config.appPass,
      },
    });

    try {
      await transporter.sendMail({
        from: `"${this.config.fromName}" <${this.config.user}>`,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });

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

export function createEmailService(env: Env, db: AppDb): EmailService {
  if (env.EMAIL_PROVIDER === 'gmail-smtp' && env.GMAIL_USER && env.GMAIL_APP_PASS) {
    return new GmailSmtpEmailService(db, {
      user: env.GMAIL_USER,
      appPass: env.GMAIL_APP_PASS,
      fromName: env.GMAIL_FROM_NAME || 'together.pl',
    });
  }
  return new DevEmailService(db);
}
