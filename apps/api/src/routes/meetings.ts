import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { and, asc, desc, eq, gte, inArray, ne } from 'drizzle-orm';
import {
  createChatMessageSchema,
  createMeetingCommentSchema,
  createMeetingSchema,
  endorseParticipantSchema,
  haversineDistanceKm,
  isMeetingArchived,
  isWithinRadiusKm,
  listMeetingsQuerySchema,
  meetingChatMessageSchema,
  meetingCommentSchema,
  meetingDetailsSchema,
  meetingSummarySchema,
  respondToMeetingSchema,
  updateArrivalStatusSchema,
  updateMeetingSchema,
  type CommentAuthorRole,
  type MeetingComment,
  type MeetingDetails,
  type MeetingSummary,
} from '@together/shared';
import {
  meetingChatMessages,
  meetingComments,
  meetingEndorsements,
  meetingResponses,
  meetingWaitlist,
  meetings,
  users,
} from '../db/schema.js';
import { buildAvatarUrl } from '../lib/avatar.js';
import { getBlockedUserIds } from '../lib/blocks.js';
import { isAdminRow, requireAdminMiddleware, requireAuthMiddleware } from '../lib/jwt.js';
import {
  notifyCreatorOnJoin,
  notifyCreatorOnLeave,
  notifyNearbyUsers,
  notifyOnNewChatMessage,
  notifyOnNewComment,
  notifyParticipantsOnCancel,
  notifyParticipantsOnUpdate,
  notifyWaitlistSpotOpen,
} from '../services/meetingNotifications.js';
import type { AppBindings } from '../types.js';

const errorSchema = z.object({
  error: z.string(),
  message: z.string(),
});

const meetingIdParamSchema = z.object({
  id: z.string().min(1),
});

const MAX_MEETINGS_PER_DAY = 10;
const MEETING_RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000; // 24h

const listMeetingsRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Meetings'],
  summary: 'Lista spotkań (z opcjonalnym filtrem lokalizacji, promienia i trybu)',
  request: {
    query: listMeetingsQuerySchema,
  },
  responses: {
    200: {
      description: 'Lista spotkań',
      content: {
        'application/json': {
          schema: z.object({
            meetings: z.array(meetingSummarySchema),
          }),
        },
      },
    },
  },
});

const getMeetingRoute = createRoute({
  method: 'get',
  path: '/{id}',
  tags: ['Meetings'],
  summary: 'Szczegóły spotkania wraz z listą uczestników',
  request: {
    params: meetingIdParamSchema,
  },
  responses: {
    200: {
      description: 'Szczegóły spotkania',
      content: { 'application/json': { schema: meetingDetailsSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const createMeetingRoute = createRoute({
  method: 'post',
  path: '/',
  tags: ['Meetings'],
  summary: 'Utworzenie nowego spotkania i powiadomienie użytkowników w okolicy',
  middleware: [requireAuthMiddleware],
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: createMeetingSchema } },
    },
  },
  responses: {
    201: {
      description: 'Spotkanie utworzone',
      content: { 'application/json': { schema: meetingDetailsSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    429: {
      description: 'Przekroczono limit 10 spotkań na dobę',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const respondToMeetingRoute = createRoute({
  method: 'post',
  path: '/{id}/respond',
  tags: ['Meetings'],
  summary: 'Akceptacja lub odrzucenie spotkania przez zalogowanego użytkownika',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: respondToMeetingSchema } },
    },
  },
  responses: {
    200: {
      description: 'Zaktualizowane szczegóły spotkania',
      content: { 'application/json': { schema: meetingDetailsSchema } },
    },
    400: {
      description: 'Nieprawidłowa operacja (np. własne spotkanie lub anulowane)',
      content: { 'application/json': { schema: errorSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
    409: {
      description: 'Brak wolnych miejsc na spotkanie',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const leaveMeetingRoute = createRoute({
  method: 'post',
  path: '/{id}/leave',
  tags: ['Meetings'],
  summary: 'Wypisanie się ze spotkania przez zapisanego uczestnika',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
  },
  responses: {
    200: {
      description: 'Zaktualizowane szczegóły spotkania po wypisaniu się',
      content: { 'application/json': { schema: meetingDetailsSchema } },
    },
    400: {
      description: 'Nie można wypisać się ze spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const cancelMeetingRoute = createRoute({
  method: 'delete',
  path: '/{id}',
  tags: ['Meetings'],
  summary: 'Anulowanie spotkania przez jego twórcę',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
  },
  responses: {
    200: {
      description: 'Spotkanie anulowane',
      content: {
        'application/json': { schema: z.object({ ok: z.boolean() }) },
      },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    403: {
      description: 'Brak uprawnień',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const updateMeetingRoute = createRoute({
  method: 'patch',
  path: '/{id}',
  tags: ['Meetings'],
  summary: 'Edycja spotkania przez jego twórcę',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: updateMeetingSchema } },
    },
  },
  responses: {
    200: {
      description: 'Zaktualizowane szczegóły spotkania',
      content: { 'application/json': { schema: meetingDetailsSchema } },
    },
    400: {
      description: 'Nieprawidłowa operacja (np. limit mniejszy niż liczba uczestników lub spotkanie anulowane)',
      content: { 'application/json': { schema: errorSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    403: {
      description: 'Tylko twórca może edytować spotkanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const listCommentsRoute = createRoute({
  method: 'get',
  path: '/{id}/comments',
  tags: ['Meetings'],
  summary: 'Lista komentarzy pod spotkaniem wraz z rolą autora (założyciel / bierze udział)',
  request: {
    params: meetingIdParamSchema,
  },
  responses: {
    200: {
      description: 'Lista komentarzy',
      content: {
        'application/json': {
          schema: z.object({
            comments: z.array(meetingCommentSchema),
          }),
        },
      },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const createCommentRoute = createRoute({
  method: 'post',
  path: '/{id}/comments',
  tags: ['Meetings'],
  summary: 'Dodanie komentarza do spotkania przez zalogowanego użytkownika',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: createMeetingCommentSchema } },
    },
  },
  responses: {
    201: {
      description: 'Komentarz został dodany',
      content: { 'application/json': { schema: meetingCommentSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const endorseParticipantRoute = createRoute({
  method: 'post',
  path: '/{id}/endorse',
  tags: ['Meetings'],
  summary: 'Wystawienie pozytywnego polecenia uczestnikowi lub organizatorowi po zakończonym spotkaniu',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: endorseParticipantSchema } },
    },
  },
  responses: {
    200: {
      description: 'Polecenie zapisane',
      content: { 'application/json': { schema: meetingDetailsSchema } },
    },
    400: {
      description: 'Nieprawidłowa operacja (np. spotkanie jeszcze trwa lub polecenie samego siebie)',
      content: { 'application/json': { schema: errorSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    403: {
      description: 'Polecenia mogą wystawiać tylko uczestnicy i organizator spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const listChatMessagesRoute = createRoute({
  method: 'get',
  path: '/{id}/chat',
  tags: ['Meetings'],
  summary: 'Pobranie prywatnego czatu uczestników spotkania (tylko organizator i zapisani)',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
  },
  responses: {
    200: {
      description: 'Lista wiadomości na czacie',
      content: {
        'application/json': {
          schema: z.object({
            messages: z.array(meetingChatMessageSchema),
          }),
        },
      },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    403: {
      description: 'Czat tylko dla organizatora i zaakceptowanych uczestników',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const createChatMessageRoute = createRoute({
  method: 'post',
  path: '/{id}/chat',
  tags: ['Meetings'],
  summary: 'Wysłanie wiadomości na czacie uczestników spotkania',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: createChatMessageSchema } },
    },
  },
  responses: {
    201: {
      description: 'Wiadomość wysłana',
      content: { 'application/json': { schema: meetingChatMessageSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    403: {
      description: 'Czat tylko dla organizatora i zaakceptowanych uczestników',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const updateArrivalStatusRoute = createRoute({
  method: 'patch',
  path: '/{id}/arrival-status',
  tags: ['Meetings'],
  summary: 'Ustawienie szybkiego statusu dotarcia uczestnika (Już idę / Jestem na miejscu / Spóźnię się)',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: updateArrivalStatusSchema } },
    },
  },
  responses: {
    200: {
      description: 'Zaktualizowane szczegóły spotkania',
      content: { 'application/json': { schema: meetingDetailsSchema } },
    },
    400: {
      description: 'Spotkanie jest zakończone lub anulowane',
      content: { 'application/json': { schema: errorSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    403: {
      description: 'Tylko zaakceptowani uczestnicy mogą ustawiać status dotarcia',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const joinWaitlistRoute = createRoute({
  method: 'post',
  path: '/{id}/waitlist',
  tags: ['Meetings'],
  summary: 'Zapisanie się na listę rezerwową pełnego spotkania',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
  },
  responses: {
    200: {
      description: 'Zapisano na listę rezerwową',
      content: { 'application/json': { schema: meetingDetailsSchema } },
    },
    400: {
      description: 'Nie można zapisać się na listę rezerwową',
      content: { 'application/json': { schema: errorSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const leaveWaitlistRoute = createRoute({
  method: 'delete',
  path: '/{id}/waitlist',
  tags: ['Meetings'],
  summary: 'Wypisanie się z listy rezerwowej spotkania',
  middleware: [requireAuthMiddleware],
  request: {
    params: meetingIdParamSchema,
  },
  responses: {
    200: {
      description: 'Wypisano z listy rezerwowej',
      content: { 'application/json': { schema: meetingDetailsSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const hardDeleteMeetingRoute = createRoute({
  method: 'delete',
  path: '/{id}/permanent',
  tags: ['Meetings', 'Admin'],
  summary: 'Trwałe usunięcie spotkania z bazy danych (wyłącznie dla administratora)',
  middleware: [requireAdminMiddleware],
  request: {
    params: meetingIdParamSchema,
  },
  responses: {
    200: {
      description: 'Spotkanie trwale usunięte',
      content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    403: {
      description: 'Brak uprawnień administratora',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono spotkania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

export interface MeetingsRouterOptions {
  awaitNotifications?: boolean;
}

export function createMeetingsRouter(options: MeetingsRouterOptions = {}) {
  const router = new OpenAPIHono<AppBindings>();

  async function buildMeetingDetails(
    db: AppBindings['Variables']['db'],
    meetingId: string,
    currentUser: AppBindings['Variables']['user'],
  ): Promise<MeetingDetails | null> {
    const row = await db
      .select({
        meeting: meetings,
        creatorName: users.displayName,
        creatorEmail: users.email,
        creatorRole: users.role,
      })
      .from(meetings)
      .innerJoin(users, eq(meetings.creatorId, users.id))
      .where(eq(meetings.id, meetingId))
      .get();

    if (!row) return null;

    const responses = await db
      .select({
        userId: meetingResponses.userId,
        decision: meetingResponses.decision,
        arrivalStatus: meetingResponses.arrivalStatus,
        arrivalEtaMinutes: meetingResponses.arrivalEtaMinutes,
        arrivalUpdatedAt: meetingResponses.arrivalUpdatedAt,
        createdAt: meetingResponses.createdAt,
        displayName: users.displayName,
        email: users.email,
        role: users.role,
        avatarUpdatedAt: users.avatarUpdatedAt,
      })
      .from(meetingResponses)
      .innerJoin(users, eq(meetingResponses.userId, users.id))
      .where(eq(meetingResponses.meetingId, meetingId))
      .all();

    const participants = responses
      .filter((r) => r.decision === 'ACCEPTED')
      .map((r) => ({
        userId: r.userId,
        displayName: r.displayName,
        isAdmin: isAdminRow(r.email, r.role),
        avatarUrl: buildAvatarUrl(r.userId, r.avatarUpdatedAt),
        joinedAt: r.createdAt,
        arrivalStatus: r.arrivalStatus ?? null,
        arrivalEtaMinutes: r.arrivalEtaMinutes ?? null,
        arrivalUpdatedAt: r.arrivalUpdatedAt ?? null,
      }));

    const acceptedUserIds = new Set(participants.map((p) => p.userId));

    const commentRows = await db
      .select({
        comment: meetingComments,
        authorName: users.displayName,
        authorEmail: users.email,
        authorRoleDb: users.role,
        authorAvatarUpdatedAt: users.avatarUpdatedAt,
      })
      .from(meetingComments)
      .innerJoin(users, eq(meetingComments.authorId, users.id))
      .where(eq(meetingComments.meetingId, meetingId))
      .orderBy(asc(meetingComments.createdAt))
      .all();

    const blockedIds = currentUser
      ? await getBlockedUserIds(db, currentUser.id)
      : new Set<string>();

    const comments: MeetingComment[] = commentRows
      .filter((cRow) => !blockedIds.has(cRow.comment.authorId))
      .map((cRow) => {
      const authorRole: CommentAuthorRole =
        cRow.comment.authorId === row.meeting.creatorId
          ? 'CREATOR'
          : acceptedUserIds.has(cRow.comment.authorId)
            ? 'PARTICIPANT'
            : 'NONE';

      return {
        id: cRow.comment.id,
        meetingId: cRow.comment.meetingId,
        authorId: cRow.comment.authorId,
        authorName: cRow.authorName,
        authorIsAdmin: isAdminRow(cRow.authorEmail, cRow.authorRoleDb),
        authorAvatarUrl: buildAvatarUrl(cRow.comment.authorId, cRow.authorAvatarUpdatedAt),
        authorRole,
        content: cRow.comment.content,
        createdAt: cRow.comment.createdAt,
      };
    });

    const myResponse = currentUser
      ? responses.find((r) => r.userId === currentUser.id)
      : undefined;

    const distanceKm =
      currentUser && currentUser.homeLat !== null && currentUser.homeLng !== null
        ? haversineDistanceKm(
            { lat: currentUser.homeLat, lng: currentUser.homeLng },
            { lat: row.meeting.lat, lng: row.meeting.lng },
          )
        : null;

    const myEndorsedRows = currentUser
      ? await db
          .select({ toUserId: meetingEndorsements.toUserId })
          .from(meetingEndorsements)
          .where(
            and(
              eq(meetingEndorsements.meetingId, meetingId),
              eq(meetingEndorsements.fromUserId, currentUser.id),
            ),
          )
          .all()
      : [];

    const waitlistRows = await db
      .select({ userId: meetingWaitlist.userId })
      .from(meetingWaitlist)
      .where(eq(meetingWaitlist.meetingId, meetingId))
      .all();

    return {
      id: row.meeting.id,
      creatorId: row.meeting.creatorId,
      creatorName: row.creatorName,
      creatorIsAdmin: isAdminRow(row.creatorEmail, row.creatorRole),
      title: row.meeting.title,
      description: row.meeting.description,
      mode: row.meeting.mode,
      category: row.meeting.category,
      startsAt: row.meeting.startsAt,
      durationMinutes: row.meeting.durationMinutes ?? null,
      lat: row.meeting.lat,
      lng: row.meeting.lng,
      locationName: row.meeting.locationName,
      maxParticipants: row.meeting.maxParticipants ?? null,
      ageMin: row.meeting.ageMin ?? null,
      ageMax: row.meeting.ageMax ?? null,
      acceptedCount: participants.length,
      status: row.meeting.status,
      isArchived: isMeetingArchived(row.meeting),
      distanceKm,
      myDecision: myResponse?.decision ?? null,
      isCreator: currentUser?.id === row.meeting.creatorId,
      createdAt: row.meeting.createdAt,
      participants,
      comments,
      myEndorsedUserIds: myEndorsedRows.map((e) => e.toUserId),
      waitlistCount: waitlistRows.length,
      isOnWaitlist: Boolean(currentUser && waitlistRows.some((w) => w.userId === currentUser.id)),
    };
  }

  router.openapi(listMeetingsRoute, async (c) => {
    const query = c.req.valid('query');
    const db = c.get('db');
    const currentUser = c.get('user');

    const conditions = [ne(meetings.status, 'CANCELLED')];
    if (query.mode) {
      conditions.push(eq(meetings.mode, query.mode));
    }
    if (query.category) {
      conditions.push(eq(meetings.category, query.category));
    }
    if (query.mine && currentUser) {
      conditions.push(eq(meetings.creatorId, currentUser.id));
    }

    const rows = await db
      .select({
        meeting: meetings,
        creatorName: users.displayName,
        creatorEmail: users.email,
        creatorRole: users.role,
      })
      .from(meetings)
      .innerJoin(users, eq(meetings.creatorId, users.id))
      .where(and(...conditions))
      .orderBy(desc(meetings.createdAt))
      .all();

    const meetingIds = rows.map((r) => r.meeting.id);
    const allResponses =
      meetingIds.length > 0
        ? await db
            .select()
            .from(meetingResponses)
            .where(inArray(meetingResponses.meetingId, meetingIds))
            .all()
        : [];

    const acceptedCountMap = new Map<string, number>();
    const myDecisionMap = new Map<string, 'ACCEPTED' | 'REJECTED'>();

    for (const resp of allResponses) {
      if (resp.decision === 'ACCEPTED') {
        acceptedCountMap.set(resp.meetingId, (acceptedCountMap.get(resp.meetingId) ?? 0) + 1);
      }
      if (currentUser && resp.userId === currentUser.id) {
        myDecisionMap.set(resp.meetingId, resp.decision);
      }
    }

    const refLat = query.lat ?? currentUser?.homeLat ?? null;
    const refLng = query.lng ?? currentUser?.homeLng ?? null;
    const refCoords =
      refLat !== null && refLng !== null ? { lat: refLat, lng: refLng } : null;

    const now = new Date();
    const searchQuery = query.q?.trim().toLowerCase() || '';
    const blockedIds = currentUser
      ? await getBlockedUserIds(db, currentUser.id)
      : new Set<string>();
    const result: MeetingSummary[] = [];

    for (const row of rows) {
      if (blockedIds.has(row.meeting.creatorId)) {
        continue;
      }
      if (searchQuery) {
        const haystack =
          `${row.meeting.title} ${row.meeting.description} ${row.meeting.locationName} ${row.creatorName}`.toLowerCase();
        if (!haystack.includes(searchQuery)) {
          continue;
        }
      }
      const isCreator = currentUser?.id === row.meeting.creatorId;
      const myDecision = myDecisionMap.get(row.meeting.id) ?? null;
      const archived = isMeetingArchived(row.meeting, now);

      if (query.participating) {
        if (!currentUser || (!isCreator && myDecision !== 'ACCEPTED')) {
          continue;
        }
      } else if (!query.includeRejected && !query.mine && myDecision === 'REJECTED') {
        continue;
      }

      if (query.onlyArchived) {
        if (!archived) continue;
      } else if (!query.includeArchived && !query.participating && archived) {
        continue;
      }

      const meetingCoords = { lat: row.meeting.lat, lng: row.meeting.lng };
      const distanceKm = refCoords
        ? haversineDistanceKm(refCoords, meetingCoords)
        : null;

      if (
        refCoords &&
        query.radiusKm !== undefined &&
        !isWithinRadiusKm(refCoords, meetingCoords, query.radiusKm)
      ) {
        continue;
      }

      result.push({
        id: row.meeting.id,
        creatorId: row.meeting.creatorId,
        creatorName: row.creatorName,
        creatorIsAdmin: isAdminRow(row.creatorEmail, row.creatorRole),
        title: row.meeting.title,
        description: row.meeting.description,
        mode: row.meeting.mode,
        category: row.meeting.category,
        startsAt: row.meeting.startsAt,
        durationMinutes: row.meeting.durationMinutes ?? null,
        lat: row.meeting.lat,
        lng: row.meeting.lng,
        locationName: row.meeting.locationName,
        maxParticipants: row.meeting.maxParticipants ?? null,
        ageMin: row.meeting.ageMin ?? null,
        ageMax: row.meeting.ageMax ?? null,
        acceptedCount: acceptedCountMap.get(row.meeting.id) ?? 0,
        status: row.meeting.status,
        isArchived: archived,
        distanceKm,
        myDecision,
        isCreator,
        createdAt: row.meeting.createdAt,
      });
    }

    result.sort((a, b) => {
      if (a.isArchived !== b.isArchived) {
        return a.isArchived ? 1 : -1;
      }
      if (!a.isArchived && a.mode !== b.mode) {
        return a.mode === 'NOW' ? -1 : 1;
      }
      if (!a.isArchived && a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      return new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime();
    });

    return c.json({ meetings: result }, 200);
  });

  router.openapi(getMeetingRoute, async (c) => {
    const { id } = c.req.valid('param');
    const details = await buildMeetingDetails(c.get('db'), id, c.get('user'));
    if (!details) {
      return c.json(
        { error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' },
        404,
      );
    }
    return c.json(details, 200);
  });

  router.openapi(createMeetingRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const body = c.req.valid('json');
    const db = c.get('db');
    const nowDate = new Date();
    const now = nowDate.toISOString();

    if (user.role !== 'ADMIN') {
      const windowStartIso = new Date(
        nowDate.getTime() - MEETING_RATE_LIMIT_WINDOW_MS,
      ).toISOString();
      const recentMeetings = await db
        .select({ createdAt: meetings.createdAt })
        .from(meetings)
        .where(and(eq(meetings.creatorId, user.id), gte(meetings.createdAt, windowStartIso)))
        .orderBy(asc(meetings.createdAt))
        .all();

      if (recentMeetings.length >= MAX_MEETINGS_PER_DAY) {
        const oldestCreatedMs = new Date(recentMeetings[0]!.createdAt).getTime();
        const retryAfterSec = Math.max(
          1,
          Math.ceil((oldestCreatedMs + MEETING_RATE_LIMIT_WINDOW_MS - nowDate.getTime()) / 1000),
        );
        const retryAfterMin = Math.max(1, Math.ceil(retryAfterSec / 60));
        const retryLabel =
          retryAfterMin >= 60
            ? `za ok. ${Math.ceil(retryAfterMin / 60)} godz.`
            : `za ok. ${retryAfterMin} min.`;
        c.header('Retry-After', String(retryAfterSec));
        return c.json(
          {
            error: 'RATE_LIMIT_EXCEEDED',
            message: `Możesz utworzyć maksymalnie ${MAX_MEETINGS_PER_DAY} spotkań w ciągu doby. Spróbuj ponownie ${retryLabel}`,
          },
          429,
        );
      }
    }

    const id = crypto.randomUUID();
    const startsAt = body.mode === 'NOW' ? now : (body.startsAt ?? now);

    const newMeeting = {
      id,
      creatorId: user.id,
      title: body.title,
      description: body.description ?? '',
      mode: body.mode,
      category: body.category ?? 'OTHER',
      startsAt,
      durationMinutes: body.durationMinutes ?? null,
      lat: body.lat,
      lng: body.lng,
      locationName: body.locationName,
      maxParticipants: body.maxParticipants ?? null,
      ageMin: body.ageMin ?? null,
      ageMax: body.ageMax ?? null,
      status: 'OPEN' as const,
      reminderSentAt: null,
      createdAt: now,
    };

    await db.insert(meetings).values(newMeeting);

    // Broadcast nearby emails only for verified accounts (or admins) to prevent bot/throwaway spam
    if (user.emailVerified || user.role === 'ADMIN') {
      const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
      const notificationTask = notifyNearbyUsers({
        db,
        emailService: c.get('emailService'),
        pushService: c.get('pushService'),
        meeting: newMeeting,
        creatorName: user.displayName,
        appUrl,
      });

      if (options.awaitNotifications) {
        await notificationTask;
      } else {
        try {
          c.executionCtx.waitUntil(notificationTask);
        } catch {
          await notificationTask;
        }
      }
    }

    const details = await buildMeetingDetails(db, id, user);
    if (!details) {
      throw new Error('Failed to load newly created meeting');
    }

    return c.json(details, 201);
  });

  router.openapi(respondToMeetingRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const { decision } = c.req.valid('json');
    const db = c.get('db');

    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json(
        { error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' },
        404,
      );
    }

    if (meeting.status === 'CANCELLED') {
      return c.json(
        { error: 'MEETING_CANCELLED', message: 'To spotkanie zostało anulowane.' },
        400,
      );
    }

    if (meeting.creatorId === user.id) {
      return c.json(
        {
          error: 'CREATOR_CANNOT_RESPOND',
          message: 'Jesteś twórcą tego spotkania.',
        },
        400,
      );
    }

    const blockedIds = await getBlockedUserIds(db, user.id);
    if (blockedIds.has(meeting.creatorId)) {
      return c.json(
        {
          error: 'USER_BLOCKED',
          message: 'Nie możesz dołączyć do tego spotkania z powodu blokady.',
        },
        400,
      );
    }

    const existing = await db
      .select()
      .from(meetingResponses)
      .where(
        and(
          eq(meetingResponses.meetingId, id),
          eq(meetingResponses.userId, user.id),
        ),
      )
      .get();

    const acceptedRows = await db
      .select({ id: meetingResponses.id })
      .from(meetingResponses)
      .where(
        and(
          eq(meetingResponses.meetingId, id),
          eq(meetingResponses.decision, 'ACCEPTED'),
        ),
      )
      .all();

    let acceptedCount = acceptedRows.length;
    let newlyAccepted = false;

    if (decision === 'ACCEPTED') {
      if (existing?.decision === 'ACCEPTED') {
        const details = await buildMeetingDetails(db, id, user);
        return c.json(details!, 200);
      }

      if (
        meeting.maxParticipants !== null &&
        acceptedCount >= meeting.maxParticipants
      ) {
        return c.json(
          {
            error: 'MEETING_FULL',
            message: 'Wszystkie miejsca na to spotkanie są już zajęte.',
          },
          409,
        );
      }

      const now = new Date().toISOString();
      if (existing) {
        await db
          .update(meetingResponses)
          .set({ decision: 'ACCEPTED', createdAt: now })
          .where(eq(meetingResponses.id, existing.id));
      } else {
        await db.insert(meetingResponses).values({
          id: crypto.randomUUID(),
          meetingId: id,
          userId: user.id,
          decision: 'ACCEPTED',
          createdAt: now,
        });
      }

      acceptedCount += 1;
      newlyAccepted = true;

      // Remove from waitlist if user was waiting for a spot
      await db
        .delete(meetingWaitlist)
        .where(and(eq(meetingWaitlist.meetingId, id), eq(meetingWaitlist.userId, user.id)));

      if (
        meeting.maxParticipants !== null &&
        acceptedCount >= meeting.maxParticipants
      ) {
        await db
          .update(meetings)
          .set({ status: 'FULL' })
          .where(eq(meetings.id, id));
      }
    } else {
      const now = new Date().toISOString();
      if (existing) {
        await db
          .update(meetingResponses)
          .set({ decision: 'REJECTED', createdAt: now })
          .where(eq(meetingResponses.id, existing.id));

        if (existing.decision === 'ACCEPTED') {
          acceptedCount = Math.max(0, acceptedCount - 1);
          if (meeting.status === 'FULL') {
            await db
              .update(meetings)
              .set({ status: 'OPEN' })
              .where(eq(meetings.id, id));
          }
        }
      } else {
        await db.insert(meetingResponses).values({
          id: crypto.randomUUID(),
          meetingId: id,
          userId: user.id,
          decision: 'REJECTED',
          createdAt: now,
        });
      }
    }

    if (newlyAccepted) {
      const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
      const notifyTask = notifyCreatorOnJoin({
        db,
        emailService: c.get('emailService'),
        pushService: c.get('pushService'),
        meeting,
        participantName: user.displayName,
        acceptedCount,
        appUrl,
      });

      if (options.awaitNotifications) {
        await notifyTask;
      } else {
        try {
          c.executionCtx.waitUntil(notifyTask);
        } catch {
          await notifyTask;
        }
      }
    }

    const details = await buildMeetingDetails(db, id, user);
    return c.json(details!, 200);
  });

  router.openapi(leaveMeetingRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const db = c.get('db');
    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();

    if (!meeting) {
      return c.json(
        { error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' },
        404,
      );
    }

    if (meeting.creatorId === user.id) {
      return c.json(
        { error: 'CREATOR_CANNOT_LEAVE', message: 'Twórca nie może wypisać się z własnego spotkania.' },
        400,
      );
    }

    if (meeting.status === 'CANCELLED') {
      return c.json(
        { error: 'MEETING_CANCELLED', message: 'To spotkanie zostało anulowane.' },
        400,
      );
    }

    const existing = await db
      .select()
      .from(meetingResponses)
      .where(
        and(
          eq(meetingResponses.meetingId, id),
          eq(meetingResponses.userId, user.id),
        ),
      )
      .get();

    if (!existing || existing.decision !== 'ACCEPTED') {
      return c.json(
        { error: 'NOT_PARTICIPATING', message: 'Nie jesteś zapisany(a) na to spotkanie.' },
        400,
      );
    }

    await db.delete(meetingResponses).where(eq(meetingResponses.id, existing.id));

    const remainingRows = await db
      .select({ id: meetingResponses.id })
      .from(meetingResponses)
      .where(
        and(
          eq(meetingResponses.meetingId, id),
          eq(meetingResponses.decision, 'ACCEPTED'),
        ),
      )
      .all();

    const acceptedCount = remainingRows.length;
    const reopenedFromFull =
      meeting.status === 'FULL' &&
      (meeting.maxParticipants === null || acceptedCount < meeting.maxParticipants);
    if (reopenedFromFull) {
      await db.update(meetings).set({ status: 'OPEN' }).where(eq(meetings.id, id));
    }

    const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
    const notifyTask = (async () => {
      await notifyCreatorOnLeave({
        db,
        emailService: c.get('emailService'),
        pushService: c.get('pushService'),
        meeting,
        participantName: user.displayName,
        acceptedCount,
        appUrl,
      });
      if (reopenedFromFull) {
        await notifyWaitlistSpotOpen({
          db,
          emailService: c.get('emailService'),
          pushService: c.get('pushService'),
          meeting,
          appUrl,
        });
      }
    })();

    if (options.awaitNotifications) {
      await notifyTask;
    } else {
      try {
        c.executionCtx.waitUntil(notifyTask);
      } catch {
        await notifyTask;
      }
    }

    const details = await buildMeetingDetails(db, id, user);
    return c.json(details!, 200);
  });

  router.openapi(cancelMeetingRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const db = c.get('db');
    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();

    if (!meeting) {
      return c.json(
        { error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' },
        404,
      );
    }

    if (meeting.creatorId !== user.id && user.role !== 'ADMIN') {
      return c.json(
        { error: 'FORBIDDEN', message: 'Tylko twórca lub administrator może anulować spotkanie.' },
        403,
      );
    }

    if (meeting.status === 'CANCELLED') {
      return c.json({ ok: true }, 200);
    }

    await db
      .update(meetings)
      .set({ status: 'CANCELLED' })
      .where(eq(meetings.id, id));

    const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
    const cancelNotifyTask = notifyParticipantsOnCancel({
      db,
      emailService: c.get('emailService'),
      pushService: c.get('pushService'),
      meeting,
      creatorName: user.displayName,
      appUrl,
    });

    if (options.awaitNotifications) {
      await cancelNotifyTask;
    } else {
      try {
        c.executionCtx.waitUntil(cancelNotifyTask);
      } catch {
        await cancelNotifyTask;
      }
    }

    return c.json({ ok: true }, 200);
  });

  router.openapi(updateMeetingRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const db = c.get('db');

    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json(
        { error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' },
        404,
      );
    }

    if (meeting.creatorId !== user.id && user.role !== 'ADMIN') {
      return c.json(
        { error: 'FORBIDDEN', message: 'Tylko twórca lub administrator może edytować spotkanie.' },
        403,
      );
    }

    if (meeting.status === 'CANCELLED') {
      return c.json(
        {
          error: 'MEETING_CANCELLED',
          message: 'Nie można edytować anulowanego spotkania.',
        },
        400,
      );
    }

    const acceptedRows = await db
      .select({ id: meetingResponses.id })
      .from(meetingResponses)
      .where(
        and(
          eq(meetingResponses.meetingId, id),
          eq(meetingResponses.decision, 'ACCEPTED'),
        ),
      )
      .all();

    const acceptedCount = acceptedRows.length;
    const nextMaxParticipants = body.maxParticipants ?? null;

    if (nextMaxParticipants !== null && nextMaxParticipants < acceptedCount) {
      return c.json(
        {
          error: 'INVALID_MAX_PARTICIPANTS',
          message: `Limit uczestników nie może być mniejszy niż aktualna liczba zapisanych osób (${acceptedCount}).`,
        },
        400,
      );
    }

    const nextStartsAt =
      body.mode === 'NOW'
        ? meeting.mode === 'NOW'
          ? meeting.startsAt
          : new Date().toISOString()
        : (body.startsAt ?? meeting.startsAt);

    const nextStatus =
      nextMaxParticipants !== null && acceptedCount >= nextMaxParticipants
        ? ('FULL' as const)
        : ('OPEN' as const);

    const updatedMeeting = {
      ...meeting,
      title: body.title,
      description: body.description ?? '',
      mode: body.mode,
      category: body.category ?? 'OTHER',
      startsAt: nextStartsAt,
      durationMinutes: body.durationMinutes ?? null,
      lat: body.lat,
      lng: body.lng,
      locationName: body.locationName,
      maxParticipants: nextMaxParticipants,
      ageMin: body.ageMin ?? null,
      ageMax: body.ageMax ?? null,
      status: nextStatus,
      reminderSentAt:
        nextStartsAt !== meeting.startsAt ? null : meeting.reminderSentAt,
    };

    await db
      .update(meetings)
      .set({
        title: updatedMeeting.title,
        description: updatedMeeting.description,
        mode: updatedMeeting.mode,
        category: updatedMeeting.category,
        startsAt: updatedMeeting.startsAt,
        durationMinutes: updatedMeeting.durationMinutes,
        lat: updatedMeeting.lat,
        lng: updatedMeeting.lng,
        locationName: updatedMeeting.locationName,
        maxParticipants: updatedMeeting.maxParticipants,
        ageMin: updatedMeeting.ageMin,
        ageMax: updatedMeeting.ageMax,
        status: updatedMeeting.status,
        reminderSentAt: updatedMeeting.reminderSentAt,
      })
      .where(eq(meetings.id, id));

    const reopenedFromFull = meeting.status === 'FULL' && nextStatus === 'OPEN';
    if (acceptedCount > 0 || reopenedFromFull) {
      const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
      const notifyTask = (async () => {
        if (acceptedCount > 0) {
          await notifyParticipantsOnUpdate({
            db,
            emailService: c.get('emailService'),
            pushService: c.get('pushService'),
            meeting: updatedMeeting,
            creatorName: user.displayName,
            appUrl,
          });
        }
        if (reopenedFromFull) {
          await notifyWaitlistSpotOpen({
            db,
            emailService: c.get('emailService'),
            pushService: c.get('pushService'),
            meeting: updatedMeeting,
            appUrl,
          });
        }
      })();

      if (options.awaitNotifications) {
        await notifyTask;
      } else {
        try {
          c.executionCtx.waitUntil(notifyTask);
        } catch {
          await notifyTask;
        }
      }
    }

    const details = await buildMeetingDetails(db, id, user);
    return c.json(details!, 200);
  });

  router.openapi(listCommentsRoute, async (c) => {
    const { id } = c.req.valid('param');
    const details = await buildMeetingDetails(c.get('db'), id, c.get('user'));
    if (!details) {
      return c.json(
        { error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' },
        404,
      );
    }
    return c.json({ comments: details.comments }, 200);
  });

  router.openapi(createCommentRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const db = c.get('db');

    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json(
        { error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' },
        404,
      );
    }

    const now = new Date().toISOString();
    const commentId = crypto.randomUUID();

    await db.insert(meetingComments).values({
      id: commentId,
      meetingId: id,
      authorId: user.id,
      content: body.content,
      createdAt: now,
    });

    const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
    const commentNotifyTask = notifyOnNewComment({
      db,
      emailService: c.get('emailService'),
      pushService: c.get('pushService'),
      meeting,
      authorId: user.id,
      authorName: user.displayName,
      content: body.content,
      appUrl,
    });

    if (options.awaitNotifications) {
      await commentNotifyTask;
    } else {
      try {
        c.executionCtx.waitUntil(commentNotifyTask);
      } catch {
        await commentNotifyTask;
      }
    }

    let authorRole: CommentAuthorRole = 'NONE';
    if (meeting.creatorId === user.id) {
      authorRole = 'CREATOR';
    } else {
      const responseRow = await db
        .select({ decision: meetingResponses.decision })
        .from(meetingResponses)
        .where(
          and(
            eq(meetingResponses.meetingId, id),
            eq(meetingResponses.userId, user.id),
          ),
        )
        .get();
      if (responseRow?.decision === 'ACCEPTED') {
        authorRole = 'PARTICIPANT';
      }
    }

    return c.json(
      {
        id: commentId,
        meetingId: id,
        authorId: user.id,
        authorName: user.displayName,
        authorIsAdmin: user.role === 'ADMIN',
        authorAvatarUrl: user.avatarUrl,
        authorRole,
        content: body.content,
        createdAt: now,
      },
      201,
    );
  });

  router.openapi(endorseParticipantRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const { toUserId } = c.req.valid('json');
    const db = c.get('db');

    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json({ error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' }, 404);
    }

    if (meeting.status === 'CANCELLED') {
      return c.json(
        { error: 'MEETING_CANCELLED', message: 'Nie można oceniać anulowanego spotkania.' },
        400,
      );
    }

    if (!isMeetingArchived(meeting)) {
      return c.json(
        {
          error: 'MEETING_NOT_ARCHIVED',
          message: 'Polecenia można wystawiać dopiero po zakończeniu spotkania.',
        },
        400,
      );
    }

    if (toUserId === user.id) {
      return c.json(
        { error: 'CANNOT_ENDORSE_SELF', message: 'Nie możesz polecić samego siebie.' },
        400,
      );
    }

    const acceptedRows = await db
      .select({ userId: meetingResponses.userId })
      .from(meetingResponses)
      .where(
        and(
          eq(meetingResponses.meetingId, id),
          eq(meetingResponses.decision, 'ACCEPTED'),
        ),
      )
      .all();

    const attendeeIds = new Set<string>([
      meeting.creatorId,
      ...acceptedRows.map((r) => r.userId),
    ]);

    if (!attendeeIds.has(user.id)) {
      return c.json(
        {
          error: 'FORBIDDEN',
          message: 'Polecenia mogą wystawiać tylko osoby, które brały udział w spotkaniu.',
        },
        403,
      );
    }

    if (!attendeeIds.has(toUserId)) {
      return c.json(
        {
          error: 'TARGET_NOT_PARTICIPANT',
          message: 'Wskazana osoba nie brała udziału w tym spotkaniu.',
        },
        400,
      );
    }

    await db
      .insert(meetingEndorsements)
      .values({
        id: crypto.randomUUID(),
        meetingId: id,
        fromUserId: user.id,
        toUserId,
        createdAt: new Date().toISOString(),
      })
      .onConflictDoNothing();

    const details = await buildMeetingDetails(db, id, user);
    return c.json(details!, 200);
  });

  async function isUserMeetingMember(
    db: AppBindings['Variables']['db'],
    meetingId: string,
    creatorId: string,
    userId: string,
  ): Promise<boolean> {
    if (creatorId === userId) return true;
    const resp = await db
      .select({ decision: meetingResponses.decision })
      .from(meetingResponses)
      .where(
        and(
          eq(meetingResponses.meetingId, meetingId),
          eq(meetingResponses.userId, userId),
        ),
      )
      .get();
    return resp?.decision === 'ACCEPTED';
  }

  router.openapi(listChatMessagesRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const db = c.get('db');
    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json({ error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' }, 404);
    }

    if (!(await isUserMeetingMember(db, id, meeting.creatorId, user.id))) {
      return c.json(
        {
          error: 'FORBIDDEN',
          message: 'Czat jest dostępny tylko dla organizatora i zapisanych uczestników.',
        },
        403,
      );
    }

    const blockedIds = await getBlockedUserIds(db, user.id);
    const rows = await db
      .select({
        msg: meetingChatMessages,
        authorName: users.displayName,
        authorEmail: users.email,
        authorRoleDb: users.role,
        authorAvatarUpdatedAt: users.avatarUpdatedAt,
      })
      .from(meetingChatMessages)
      .innerJoin(users, eq(meetingChatMessages.authorId, users.id))
      .where(eq(meetingChatMessages.meetingId, id))
      .orderBy(asc(meetingChatMessages.createdAt))
      .all();

    const messages = rows
      .filter((r) => !blockedIds.has(r.msg.authorId))
      .map((r) => ({
        id: r.msg.id,
        meetingId: r.msg.meetingId,
        authorId: r.msg.authorId,
        authorName: r.authorName,
        authorIsAdmin: isAdminRow(r.authorEmail, r.authorRoleDb),
        authorAvatarUrl: buildAvatarUrl(r.msg.authorId, r.authorAvatarUpdatedAt),
        isCreator: r.msg.authorId === meeting.creatorId,
        content: r.msg.content,
        createdAt: r.msg.createdAt,
      }));

    return c.json({ messages }, 200);
  });

  router.openapi(createChatMessageRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const db = c.get('db');
    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json({ error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' }, 404);
    }

    if (!(await isUserMeetingMember(db, id, meeting.creatorId, user.id))) {
      return c.json(
        {
          error: 'FORBIDDEN',
          message: 'Czat jest dostępny tylko dla organizatora i zapisanych uczestników.',
        },
        403,
      );
    }

    const msgId = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.insert(meetingChatMessages).values({
      id: msgId,
      meetingId: id,
      authorId: user.id,
      content: body.content,
      createdAt: now,
    });

    const chatPushTask = notifyOnNewChatMessage({
      db,
      pushService: c.get('pushService'),
      meeting,
      authorId: user.id,
      authorName: user.displayName,
      content: body.content,
    });

    if (options.awaitNotifications) {
      await chatPushTask;
    } else {
      try {
        c.executionCtx.waitUntil(chatPushTask);
      } catch {
        await chatPushTask;
      }
    }

    return c.json(
      {
        id: msgId,
        meetingId: id,
        authorId: user.id,
        authorName: user.displayName,
        authorIsAdmin: user.role === 'ADMIN',
        authorAvatarUrl: user.avatarUrl,
        isCreator: user.id === meeting.creatorId,
        content: body.content,
        createdAt: now,
      },
      201,
    );
  });

  router.openapi(updateArrivalStatusRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const body = c.req.valid('json');
    const db = c.get('db');

    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json({ error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' }, 404);
    }

    if (meeting.status === 'CANCELLED' || isMeetingArchived(meeting)) {
      return c.json(
        {
          error: 'MEETING_INACTIVE',
          message: 'Nie można zmienić statusu dotarcia dla nieaktywnego spotkania.',
        },
        400,
      );
    }

    const response = await db
      .select()
      .from(meetingResponses)
      .where(
        and(
          eq(meetingResponses.meetingId, id),
          eq(meetingResponses.userId, user.id),
        ),
      )
      .get();

    if (!response || response.decision !== 'ACCEPTED') {
      return c.json(
        {
          error: 'FORBIDDEN',
          message: 'Status dotarcia mogą ustawiać tylko zapisani uczestnicy spotkania.',
        },
        403,
      );
    }

    const nextStatus = body.status;
    const nextEta =
      nextStatus === 'ON_THE_WAY' || nextStatus === 'LATE'
        ? (body.etaMinutes ?? null)
        : null;
    const nextUpdatedAt = nextStatus ? new Date().toISOString() : null;

    await db
      .update(meetingResponses)
      .set({
        arrivalStatus: nextStatus,
        arrivalEtaMinutes: nextEta,
        arrivalUpdatedAt: nextUpdatedAt,
      })
      .where(eq(meetingResponses.id, response.id));

    const details = await buildMeetingDetails(db, id, user);
    return c.json(details!, 200);
  });

  router.openapi(joinWaitlistRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const db = c.get('db');
    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json({ error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' }, 404);
    }

    if (meeting.creatorId === user.id) {
      return c.json(
        { error: 'CREATOR_CANNOT_WAITLIST', message: 'Jesteś organizatorem tego spotkania.' },
        400,
      );
    }

    if (meeting.status !== 'FULL' || isMeetingArchived(meeting)) {
      return c.json(
        {
          error: 'WAITLIST_NOT_AVAILABLE',
          message: 'Lista rezerwowa jest dostępna tylko dla pełnych, aktywnych spotkań.',
        },
        400,
      );
    }

    const blockedIds = await getBlockedUserIds(db, user.id);
    if (blockedIds.has(meeting.creatorId)) {
      return c.json(
        { error: 'USER_BLOCKED', message: 'Nie możesz zapisać się z powodu blokady.' },
        400,
      );
    }

    const existingResponse = await db
      .select({ decision: meetingResponses.decision })
      .from(meetingResponses)
      .where(and(eq(meetingResponses.meetingId, id), eq(meetingResponses.userId, user.id)))
      .get();

    if (existingResponse?.decision === 'ACCEPTED') {
      return c.json(
        { error: 'ALREADY_PARTICIPATING', message: 'Już bierzesz udział w tym spotkaniu.' },
        400,
      );
    }

    await db
      .insert(meetingWaitlist)
      .values({
        id: crypto.randomUUID(),
        meetingId: id,
        userId: user.id,
        createdAt: new Date().toISOString(),
      })
      .onConflictDoNothing();

    const details = await buildMeetingDetails(db, id, user);
    return c.json(details!, 200);
  });

  router.openapi(leaveWaitlistRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { id } = c.req.valid('param');
    const db = c.get('db');
    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json({ error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' }, 404);
    }

    await db
      .delete(meetingWaitlist)
      .where(and(eq(meetingWaitlist.meetingId, id), eq(meetingWaitlist.userId, user.id)));

    const details = await buildMeetingDetails(db, id, user);
    return c.json(details!, 200);
  });

  router.openapi(hardDeleteMeetingRoute, async (c) => {
    const user = c.get('user');
    if (!user || user.role !== 'ADMIN') {
      return c.json(
        { error: 'FORBIDDEN', message: 'Tylko administrator może trwale usunąć spotkanie.' },
        403,
      );
    }

    const { id } = c.req.valid('param');
    const db = c.get('db');
    const meeting = await db.select().from(meetings).where(eq(meetings.id, id)).get();
    if (!meeting) {
      return c.json({ error: 'NOT_FOUND', message: 'Nie znaleziono spotkania.' }, 404);
    }

    if (meeting.status !== 'CANCELLED') {
      const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
      const notifyTask = notifyParticipantsOnCancel({
        db,
        emailService: c.get('emailService'),
        pushService: c.get('pushService'),
        meeting,
        creatorName: `${user.displayName} (Administrator)`,
        appUrl,
      });
      await notifyTask;
    }

    await db.delete(meetings).where(eq(meetings.id, id));
    return c.json({ ok: true }, 200);
  });

  return router;
}
