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

export async function notifyNearbyUsers(params: {
  db: AppDb;
  emailService: EmailService;
  meeting: MeetingRow;
  creatorName: string;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, meeting, creatorName, appUrl } = params;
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
    notifiedCount += 1;
  }

  return notifiedCount;
}

export async function notifyCreatorOnJoin(params: {
  db: AppDb;
  emailService: EmailService;
  meeting: MeetingRow;
  participantName: string;
  acceptedCount: number;
  appUrl: string;
}): Promise<void> {
  const { db, emailService, meeting, participantName, acceptedCount, appUrl } = params;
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
}

export async function notifyCreatorOnLeave(params: {
  db: AppDb;
  emailService: EmailService;
  meeting: MeetingRow;
  participantName: string;
  acceptedCount: number;
  appUrl: string;
}): Promise<void> {
  const { db, emailService, meeting, participantName, acceptedCount, appUrl } = params;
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
}

export async function notifyParticipantsOnUpdate(params: {
  db: AppDb;
  emailService: EmailService;
  meeting: MeetingRow;
  creatorName: string;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, meeting, creatorName, appUrl } = params;
  const acceptedParticipants = await db
    .select({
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

  return acceptedParticipants.length;
}

export async function notifyParticipantsOnCancel(params: {
  db: AppDb;
  emailService: EmailService;
  meeting: MeetingRow;
  creatorName: string;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, meeting, creatorName, appUrl } = params;
  const acceptedParticipants = await db
    .select({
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

  return acceptedParticipants.length;
}

export async function notifyOnNewComment(params: {
  db: AppDb;
  emailService: EmailService;
  meeting: MeetingRow;
  authorId: string;
  authorName: string;
  content: string;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, meeting, authorId, authorName, content, appUrl } = params;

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

  return recipients.size;
}

const REMINDER_WINDOW_MINUTES = 65;

export async function sendUpcomingMeetingReminders(params: {
  db: AppDb;
  emailService: EmailService;
  appUrl: string;
  now?: Date;
}): Promise<{ meetingsReminded: number; emailsSent: number }> {
  const { db, emailService, appUrl, now = new Date() } = params;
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
  meeting: MeetingRow;
  appUrl: string;
}): Promise<number> {
  const { db, emailService, meeting, appUrl } = params;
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
    sentCount += 1;
  }

  return sentCount;
}
