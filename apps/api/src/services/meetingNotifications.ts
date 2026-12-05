import { and, eq, gte, isNotNull, lte, ne } from 'drizzle-orm';
import {
  MAX_NOTIFICATION_RADIUS_KM,
  getBoundingBox,
  haversineDistanceKm,
  isWithinRadiusKm,
} from '@together/shared';
import type { AppDb } from '../db/index.js';
import { users, meetingResponses, type MeetingRow } from '../db/schema.js';
import { getBlockedUserIds } from '../lib/blocks.js';
import { parseNotificationCategories } from '../lib/jwt.js';
import {
  buildMeetingUpdatedEmail,
  buildNearbyMeetingEmail,
  buildParticipantJoinedEmail,
  buildParticipantLeftEmail,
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
