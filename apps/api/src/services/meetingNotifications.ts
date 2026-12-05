import { and, asc, eq, gt, gte, isNotNull, isNull, lte, ne } from 'drizzle-orm';
import {
  MAX_NOTIFICATION_RADIUS_KM,
  getBoundingBox,
  haversineDistanceKm,
  isWithinRadiusKm,
} from '@together/shared';
import type { AppDb } from '../db/index.js';
import {
  meetings,
  meetingResponses,
  meetingWaitlist,
  users,
  type MeetingRow,
} from '../db/schema.js';
import { getBlockedUserIds } from '../lib/blocks.js';
import { parseNotificationCategories } from '../lib/jwt.js';
import {
  buildMeetingCancelledEmail,
  buildMeetingReminderEmail,
  buildMeetingUpdatedEmail,
  buildNearbyMeetingEmail,
  buildNewCommentEmail,
  buildParticipantJoinedEmail,
  buildParticipantLeftEmail,
  buildWaitlistSpotOpenEmail,
  type EmailService,
} from './email.js';
import type { PushService } from './webPush.js';

function truncateText(text: string, maxLen = 110): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1)}…`;
}

export async function notifyNearbyUsers(params: {
  db: AppDb;
  emailService: EmailService;
  pushService?: PushService;
  meeting: MeetingRow;
  creatorName: string;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, pushService, meeting, creatorName, appUrl } = params;
  const maxBox = getBoundingBox(
    { lat: meeting.lat, lng: meeting.lng },
    MAX_NOTIFICATION_RADIUS_KM,
  );

  const candidates = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.notificationsEnabled, true),
        ne(users.id, meeting.creatorId),
        isNotNull(users.homeLat),
        isNotNull(users.homeLng),
        gte(users.homeLat, maxBox.minLat),
        lte(users.homeLat, maxBox.maxLat),
        gte(users.homeLng, maxBox.minLng),
        lte(users.homeLng, maxBox.maxLng),
      ),
    )
    .all();

  const blockedIds = await getBlockedUserIds(db, meeting.creatorId);
  let notifiedCount = 0;
  const pushRecipientIds: string[] = [];

  for (const candidate of candidates) {
    if (blockedIds.has(candidate.id)) continue;
    if (candidate.homeLat === null || candidate.homeLng === null) continue;
    const candidateCoords = { lat: candidate.homeLat, lng: candidate.homeLng };
    const meetingCoords = { lat: meeting.lat, lng: meeting.lng };

    if (!isWithinRadiusKm(candidateCoords, meetingCoords, candidate.notificationRadiusKm)) {
      continue;
    }

    const preferredCategories = parseNotificationCategories(candidate.notificationCategories);
    if (
      preferredCategories.length > 0 &&
      !preferredCategories.includes(meeting.category)
    ) {
      continue;
    }

    const distanceKm = haversineDistanceKm(candidateCoords, meetingCoords);
    const email = buildNearbyMeetingEmail({
      recipientEmail: candidate.email,
      recipientName: candidate.displayName,
      creatorName,
      meetingId: meeting.id,
      title: meeting.title,
      description: meeting.description,
      locationName: meeting.locationName,
      mode: meeting.mode,
      startsAt: meeting.startsAt,
      durationMinutes: meeting.durationMinutes ?? null,
      distanceKm,
      appUrl,
    });

    await emailService.send(email);
    pushRecipientIds.push(candidate.id);
    notifiedCount += 1;
  }

  if (pushService?.enabled && pushRecipientIds.length > 0) {
    await pushService.sendToUsers(pushRecipientIds, {
      title:
        meeting.mode === 'NOW'
          ? `Spontaniczne spotkanie w okolicy: ${meeting.title}`
          : `Nowe spotkanie w okolicy: ${meeting.title}`,
      body: `${creatorName} zaprasza · ${meeting.locationName}`,
      url: `/meetings/${meeting.id}`,
      tag: `nearby-${meeting.id}`,
    });
  }

  return notifiedCount;
}

export async function notifyCreatorOnJoin(params: {
  db: AppDb;
  emailService: EmailService;
  pushService?: PushService;
  meeting: MeetingRow;
  participantName: string;
  acceptedCount: number;
  appUrl: string;
}): Promise<void> {
  const { db, emailService, pushService, meeting, participantName, acceptedCount, appUrl } = params;
  const creator = await db
    .select()
    .from(users)
    .where(eq(users.id, meeting.creatorId))
    .get();

  if (!creator) return;

  const email = buildParticipantJoinedEmail({
    creatorEmail: creator.email,
    creatorName: creator.displayName,
    participantName,
    meetingId: meeting.id,
    title: meeting.title,
    locationName: meeting.locationName,
    acceptedCount,
    maxParticipants: meeting.maxParticipants ?? null,
    appUrl,
  });

  await emailService.send(email);

  if (pushService?.enabled) {
    await pushService.sendToUsers([creator.id], {
      title: `${participantName} dołączył(a) do spotkania`,
      body: `${meeting.title} · zapisanych: ${acceptedCount}`,
      url: `/meetings/${meeting.id}`,
      tag: `join-${meeting.id}`,
    });
  }
}

export async function notifyCreatorOnLeave(params: {
  db: AppDb;
  emailService: EmailService;
  pushService?: PushService;
  meeting: MeetingRow;
  participantName: string;
  acceptedCount: number;
  appUrl: string;
}): Promise<void> {
  const { db, emailService, pushService, meeting, participantName, acceptedCount, appUrl } = params;
  const creator = await db
    .select()
    .from(users)
    .where(eq(users.id, meeting.creatorId))
    .get();

  if (!creator) return;

  const email = buildParticipantLeftEmail({
    creatorEmail: creator.email,
    creatorName: creator.displayName,
    participantName,
    meetingId: meeting.id,
    title: meeting.title,
    locationName: meeting.locationName,
    acceptedCount,
    maxParticipants: meeting.maxParticipants ?? null,
    appUrl,
  });

  await emailService.send(email);

  if (pushService?.enabled) {
    await pushService.sendToUsers([creator.id], {
      title: `${participantName} wypisał(a) się ze spotkania`,
      body: `${meeting.title} · pozostało uczestników: ${acceptedCount}`,
      url: `/meetings/${meeting.id}`,
      tag: `leave-${meeting.id}`,
    });
  }
}

export async function notifyParticipantsOnUpdate(params: {
  db: AppDb;
  emailService: EmailService;
  pushService?: PushService;
  meeting: MeetingRow;
  creatorName: string;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, pushService, meeting, creatorName, appUrl } = params;
  const acceptedParticipants = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
    })
    .from(meetingResponses)
    .innerJoin(users, eq(meetingResponses.userId, users.id))
    .where(
      and(
        eq(meetingResponses.meetingId, meeting.id),
        eq(meetingResponses.decision, 'ACCEPTED'),
      ),
    )
    .all();

  for (const participant of acceptedParticipants) {
    const email = buildMeetingUpdatedEmail({
      recipientEmail: participant.email,
      recipientName: participant.displayName,
      creatorName,
      meetingId: meeting.id,
      title: meeting.title,
      description: meeting.description,
      locationName: meeting.locationName,
      mode: meeting.mode,
      startsAt: meeting.startsAt,
      durationMinutes: meeting.durationMinutes ?? null,
      appUrl,
    });
    await emailService.send(email);
  }

  if (pushService?.enabled && acceptedParticipants.length > 0) {
    await pushService.sendToUsers(
      acceptedParticipants.map((p) => p.id),
      {
        title: `Zmiana w spotkaniu: ${meeting.title}`,
        body: `${creatorName} zaktualizował(a) szczegóły · ${meeting.locationName}`,
        url: `/meetings/${meeting.id}`,
        tag: `update-${meeting.id}`,
      },
    );
  }

  return acceptedParticipants.length;
}

export async function notifyParticipantsOnCancel(params: {
  db: AppDb;
  emailService: EmailService;
  pushService?: PushService;
  meeting: MeetingRow;
  creatorName: string;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, pushService, meeting, creatorName, appUrl } = params;
  const acceptedParticipants = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
    })
    .from(meetingResponses)
    .innerJoin(users, eq(meetingResponses.userId, users.id))
    .where(
      and(
        eq(meetingResponses.meetingId, meeting.id),
        eq(meetingResponses.decision, 'ACCEPTED'),
      ),
    )
    .all();

  for (const participant of acceptedParticipants) {
    await emailService.send(
      buildMeetingCancelledEmail({
        recipientEmail: participant.email,
        recipientName: participant.displayName,
        creatorName,
        title: meeting.title,
        locationName: meeting.locationName,
        mode: meeting.mode,
        startsAt: meeting.startsAt,
        appUrl,
      }),
    );
  }

  if (pushService?.enabled && acceptedParticipants.length > 0) {
    await pushService.sendToUsers(
      acceptedParticipants.map((p) => p.id),
      {
        title: `Odwołano spotkanie: ${meeting.title}`,
        body: `${creatorName} anulował(a) spotkanie w ${meeting.locationName}.`,
        url: '/',
        tag: `cancel-${meeting.id}`,
        urgency: 'high',
      },
    );
  }

  return acceptedParticipants.length;
}

export async function notifyOnNewComment(params: {
  db: AppDb;
  emailService: EmailService;
  pushService?: PushService;
  meeting: MeetingRow;
  authorId: string;
  authorName: string;
  content: string;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, pushService, meeting, authorId, authorName, content, appUrl } = params;

  const creator = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      commentNotificationsEnabled: users.commentNotificationsEnabled,
    })
    .from(users)
    .where(eq(users.id, meeting.creatorId))
    .get();

  const participants = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      commentNotificationsEnabled: users.commentNotificationsEnabled,
    })
    .from(meetingResponses)
    .innerJoin(users, eq(meetingResponses.userId, users.id))
    .where(
      and(
        eq(meetingResponses.meetingId, meeting.id),
        eq(meetingResponses.decision, 'ACCEPTED'),
      ),
    )
    .all();

  const blockedIds = await getBlockedUserIds(db, authorId);
  const recipients = new Map<string, { email: string; displayName: string }>();

  for (const candidate of [...(creator ? [creator] : []), ...participants]) {
    if (candidate.id === authorId) continue;
    if (blockedIds.has(candidate.id)) continue;
    if (!candidate.commentNotificationsEnabled) continue;
    recipients.set(candidate.id, {
      email: candidate.email,
      displayName: candidate.displayName,
    });
  }

  for (const recipient of recipients.values()) {
    await emailService.send(
      buildNewCommentEmail({
        recipientEmail: recipient.email,
        recipientName: recipient.displayName,
        authorName,
        meetingId: meeting.id,
        title: meeting.title,
        content,
        appUrl,
      }),
    );
  }

  if (pushService?.enabled && recipients.size > 0) {
    await pushService.sendToUsers(Array.from(recipients.keys()), {
      title: `Nowy komentarz: ${meeting.title}`,
      body: `${authorName}: ${truncateText(content)}`,
      url: `/meetings/${meeting.id}`,
      tag: `comment-${meeting.id}`,
    });
  }

  return recipients.size;
}

export async function notifyOnNewChatMessage(params: {
  db: AppDb;
  pushService?: PushService;
  meeting: MeetingRow;
  authorId: string;
  authorName: string;
  content: string;
}): Promise<number> {
  const { db, pushService, meeting, authorId, authorName, content } = params;
  if (!pushService?.enabled) return 0;

  const participants = await db
    .select({ id: meetingResponses.userId })
    .from(meetingResponses)
    .where(
      and(
        eq(meetingResponses.meetingId, meeting.id),
        eq(meetingResponses.decision, 'ACCEPTED'),
      ),
    )
    .all();

  const blockedIds = await getBlockedUserIds(db, authorId);
  const recipientIds = new Set<string>();
  if (meeting.creatorId !== authorId && !blockedIds.has(meeting.creatorId)) {
    recipientIds.add(meeting.creatorId);
  }
  for (const p of participants) {
    if (p.id !== authorId && !blockedIds.has(p.id)) {
      recipientIds.add(p.id);
    }
  }

  if (recipientIds.size === 0) return 0;

  await pushService.sendToUsers(Array.from(recipientIds), {
    title: `Czat · ${meeting.title}`,
    body: `${authorName}: ${truncateText(content)}`,
    url: `/meetings/${meeting.id}`,
    tag: `chat-${meeting.id}`,
    urgency: 'high',
  });

  return recipientIds.size;
}

const REMINDER_WINDOW_MINUTES = 65;

export async function sendUpcomingMeetingReminders(params: {
  db: AppDb;
  emailService: EmailService;
  pushService?: PushService;
  appUrl: string;
  now?: Date;
}): Promise<{ meetingsReminded: number; emailsSent: number }> {
  const { db, emailService, pushService, appUrl, now = new Date() } = params;
  const nowIso = now.toISOString();
  const windowEndIso = new Date(
    now.getTime() + REMINDER_WINDOW_MINUTES * 60_000,
  ).toISOString();

  const dueMeetings = await db
    .select()
    .from(meetings)
    .where(
      and(
        eq(meetings.mode, 'SCHEDULED'),
        ne(meetings.status, 'CANCELLED'),
        isNull(meetings.reminderSentAt),
        gt(meetings.startsAt, nowIso),
        lte(meetings.startsAt, windowEndIso),
      ),
    )
    .all();

  let meetingsReminded = 0;
  let emailsSent = 0;

  for (const meeting of dueMeetings) {
    const creator = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
      })
      .from(users)
      .where(eq(users.id, meeting.creatorId))
      .get();

    const participants = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
      })
      .from(meetingResponses)
      .innerJoin(users, eq(meetingResponses.userId, users.id))
      .where(
        and(
          eq(meetingResponses.meetingId, meeting.id),
          eq(meetingResponses.decision, 'ACCEPTED'),
        ),
      )
      .all();

    const recipients = new Map<string, { email: string; displayName: string }>();
    for (const person of [...(creator ? [creator] : []), ...participants]) {
      recipients.set(person.id, { email: person.email, displayName: person.displayName });
    }

    for (const recipient of recipients.values()) {
      await emailService.send(
        buildMeetingReminderEmail({
          recipientEmail: recipient.email,
          recipientName: recipient.displayName,
          meetingId: meeting.id,
          title: meeting.title,
          locationName: meeting.locationName,
          startsAt: meeting.startsAt,
          appUrl,
        }),
      );
      emailsSent += 1;
    }

    if (pushService?.enabled && recipients.size > 0) {
      await pushService.sendToUsers(Array.from(recipients.keys()), {
        title: `Już za chwilę: ${meeting.title}`,
        body: `Spotkanie zaczyna się wkrótce · ${meeting.locationName}`,
        url: `/meetings/${meeting.id}`,
        tag: `reminder-${meeting.id}`,
        urgency: 'high',
      });
    }

    await db
      .update(meetings)
      .set({ reminderSentAt: nowIso })
      .where(eq(meetings.id, meeting.id));
    meetingsReminded += 1;
  }

  return { meetingsReminded, emailsSent };
}

export async function notifyWaitlistSpotOpen(params: {
  db: AppDb;
  emailService: EmailService;
  pushService?: PushService;
  meeting: MeetingRow;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, pushService, meeting, appUrl } = params;
  const rows = await db
    .select({
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
    })
    .from(meetingWaitlist)
    .innerJoin(users, eq(meetingWaitlist.userId, users.id))
    .where(eq(meetingWaitlist.meetingId, meeting.id))
    .orderBy(asc(meetingWaitlist.createdAt))
    .all();

  if (rows.length === 0) return 0;

  const blockedIds = await getBlockedUserIds(db, meeting.creatorId);
  let sentCount = 0;
  const pushRecipientIds: string[] = [];

  for (const person of rows) {
    if (blockedIds.has(person.userId)) continue;
    await emailService.send(
      buildWaitlistSpotOpenEmail({
        recipientEmail: person.email,
        recipientName: person.displayName,
        meetingId: meeting.id,
        title: meeting.title,
        locationName: meeting.locationName,
        appUrl,
      }),
    );
    pushRecipientIds.push(person.userId);
    sentCount += 1;
  }

  if (pushService?.enabled && pushRecipientIds.length > 0) {
    await pushService.sendToUsers(pushRecipientIds, {
      title: `Zwolniło się miejsce: ${meeting.title}`,
      body: `Wejdź teraz, aby zapisać się na spotkanie w ${meeting.locationName}.`,
      url: `/meetings/${meeting.id}`,
      tag: `waitlist-${meeting.id}`,
      urgency: 'high',
    });
  }

  return sentCount;
}
