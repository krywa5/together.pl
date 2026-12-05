import { z } from 'zod';

export const meetingModeSchema = z.enum(['NOW', 'SCHEDULED']);
export const meetingStatusSchema = z.enum(['OPEN', 'FULL', 'CANCELLED']);
export const meetingDecisionSchema = z.enum(['ACCEPTED', 'REJECTED']);
export const arrivalStatusSchema = z.enum(['ON_THE_WAY', 'ARRIVED', 'LATE']);
export const meetingCategorySchema = z.enum([
  'WALK',
  'COFFEE',
  'SPORT',
  'BOARD_GAMES',
  'COWORKING',
  'CULTURE',
  'OTHER',
]);

export type MeetingCategory = z.infer<typeof meetingCategorySchema>;

export const MEETING_CATEGORY_META: Record<
  MeetingCategory,
  { label: string; color: string }
> = {
  WALK: { label: 'Spacer', color: 'green' },
  COFFEE: { label: 'Kawa / jedzenie', color: 'orange' },
  SPORT: { label: 'Sport', color: 'blue' },
  BOARD_GAMES: { label: 'Planszówki', color: 'violet' },
  COWORKING: { label: 'Nauka / coworking', color: 'indigo' },
  CULTURE: { label: 'Kino / kultura', color: 'pink' },
  OTHER: { label: 'Inne', color: 'gray' },
};

export const MEETING_CATEGORY_LIST = Object.entries(MEETING_CATEGORY_META).map(
  ([value, meta]) => ({
    value: value as MeetingCategory,
    label: meta.label,
    color: meta.color,
  }),
);

export const MIN_MEETING_DURATION_MINUTES = 15;
export const MAX_MEETING_DURATION_MINUTES = 24 * 60; // 1440 min = 24h
export const DEFAULT_MEETING_DURATION_MINUTES = 120; // 2h fallback when duration is not specified

export function getMeetingEndsAt(meeting: {
  startsAt: string;
  durationMinutes?: number | null;
}): Date {
  const startMs = new Date(meeting.startsAt).getTime();
  const durationMin = meeting.durationMinutes ?? DEFAULT_MEETING_DURATION_MINUTES;
  return new Date(startMs + durationMin * 60_000);
}

export function isMeetingArchived(
  meeting: { startsAt: string; durationMinutes?: number | null },
  now: Date = new Date(),
): boolean {
  return getMeetingEndsAt(meeting).getTime() <= now.getTime();
}

export function formatDurationMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) {
    return `${mins} min`;
  }
  if (mins === 0) {
    return `${hours} godz.`;
  }
  return `${hours} godz. ${mins} min`;
}

export function formatAgeRange(
  ageMin: number | null | undefined,
  ageMax: number | null | undefined,
): string | null {
  if (ageMin != null && ageMax != null) {
    return `${ageMin}–${ageMax} lat`;
  }
  if (ageMin != null) {
    return `${ageMin}+ lat`;
  }
  if (ageMax != null) {
    return `do ${ageMax} lat`;
  }
  return null;
}

export function formatArrivalStatus(
  status: 'ON_THE_WAY' | 'ARRIVED' | 'LATE' | null | undefined,
  etaMinutes?: number | null,
): string | null {
  if (!status) return null;
  if (status === 'ARRIVED') return 'Jestem na miejscu';
  if (status === 'ON_THE_WAY') {
    return etaMinutes ? `Już idę (${etaMinutes} min)` : 'Już idę';
  }
  return etaMinutes ? `Spóźnię się (${etaMinutes} min)` : 'Spóźnię się';
}

export const createMeetingSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Tytuł musi mieć co najmniej 3 znaki')
      .max(100, 'Tytuł może mieć maksymalnie 100 znaków'),
    description: z
      .string()
      .trim()
      .max(1000, 'Opis może mieć maksymalnie 1000 znaków')
      .default(''),
    mode: meetingModeSchema,
    category: meetingCategorySchema.default('OTHER'),
    startsAt: z.string().datetime({ offset: true }).optional().nullable(),
    durationMinutes: z
      .number()
      .int('Czas trwania musi być liczbą całkowitą')
      .min(MIN_MEETING_DURATION_MINUTES, 'Minimalny czas trwania to 15 minut')
      .max(
        MAX_MEETING_DURATION_MINUTES,
        'Maksymalny czas trwania to 24 godziny (1440 min)',
      )
      .nullable()
      .optional(),
    lat: z.number().min(-90, 'Nieprawidłowa szerokość geograficzna').max(90),
    lng: z.number().min(-180, 'Nieprawidłowa długość geograficzna').max(180),
    locationName: z
      .string()
      .trim()
      .min(2, 'Podaj nazwę miejsca lub wybierz punkt na mapie')
      .max(140, 'Nazwa miejsca jest zbyt długa'),
    maxParticipants: z
      .number()
      .int('Limit uczestników musi być liczbą całkowitą')
      .min(1, 'Minimalny limit to 1 osoba')
      .max(50, 'Maksymalny limit to 50 osób')
      .nullable()
      .optional(),
    ageMin: z
      .number()
      .int('Wiek musi być liczbą całkowitą')
      .min(13, 'Minimalny wiek to 13 lat')
      .max(99, 'Maksymalny wiek to 99 lat')
      .nullable()
      .optional(),
    ageMax: z
      .number()
      .int('Wiek musi być liczbą całkowitą')
      .min(13, 'Minimalny wiek to 13 lat')
      .max(99, 'Maksymalny wiek to 99 lat')
      .nullable()
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'SCHEDULED' && !data.startsAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Wybierz datę i godzinę planowanego spotkania',
        path: ['startsAt'],
      });
    }
    if (
      data.ageMin !== undefined &&
      data.ageMin !== null &&
      data.ageMax !== undefined &&
      data.ageMax !== null &&
      data.ageMin > data.ageMax
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Górna granica wieku nie może być niższa niż dolna',
        path: ['ageMax'],
      });
    }
  });

export const updateMeetingSchema = createMeetingSchema;

export const respondToMeetingSchema = z.object({
  decision: meetingDecisionSchema,
});

export const endorseParticipantSchema = z.object({
  toUserId: z.string().min(1),
});

export const updateArrivalStatusSchema = z.object({
  status: arrivalStatusSchema.nullable(),
  etaMinutes: z.number().int().min(1).max(180).nullable().optional(),
});

export const participantSummarySchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  isAdmin: z.boolean(),
  avatarUrl: z.string().nullable(),
  joinedAt: z.string(),
  arrivalStatus: arrivalStatusSchema.nullable(),
  arrivalEtaMinutes: z.number().int().nullable(),
  arrivalUpdatedAt: z.string().nullable(),
});

export const commentAuthorRoleSchema = z.enum(['CREATOR', 'PARTICIPANT', 'NONE']);

export const createMeetingCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Komentarz nie może być pusty')
    .max(1000, 'Komentarz może mieć maksymalnie 1000 znaków'),
});

export const meetingCommentSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  authorIsAdmin: z.boolean(),
  authorAvatarUrl: z.string().nullable(),
  authorRole: commentAuthorRoleSchema,
  content: z.string(),
  createdAt: z.string(),
});

export const createChatMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Wiadomość nie może być pusta')
    .max(1000, 'Wiadomość może mieć maksymalnie 1000 znaków'),
});

export const meetingChatMessageSchema = z.object({
  id: z.string(),
  meetingId: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  authorIsAdmin: z.boolean(),
  authorAvatarUrl: z.string().nullable(),
  isCreator: z.boolean(),
  content: z.string(),
  createdAt: z.string(),
});

export const meetingSummarySchema = z.object({
  id: z.string(),
  creatorId: z.string(),
  creatorName: z.string(),
  creatorIsAdmin: z.boolean(),
  title: z.string(),
  description: z.string(),
  mode: meetingModeSchema,
  category: meetingCategorySchema,
  startsAt: z.string(),
  durationMinutes: z.number().int().nullable(),
  lat: z.number(),
  lng: z.number(),
  locationName: z.string(),
  maxParticipants: z.number().int().nullable(),
  ageMin: z.number().int().nullable(),
  ageMax: z.number().int().nullable(),
  acceptedCount: z.number().int(),
  status: meetingStatusSchema,
  isArchived: z.boolean(),
  distanceKm: z.number().nullable(),
  myDecision: meetingDecisionSchema.nullable(),
  isCreator: z.boolean(),
  createdAt: z.string(),
});

export const meetingDetailsSchema = meetingSummarySchema.extend({
  participants: z.array(participantSummarySchema),
  comments: z.array(meetingCommentSchema),
  myEndorsedUserIds: z.array(z.string()),
  waitlistCount: z.number().int(),
  isOnWaitlist: z.boolean(),
});

export const listMeetingsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0).max(100).optional(),
  mode: meetingModeSchema.optional(),
  category: meetingCategorySchema.optional(),
  q: z.string().trim().max(100).optional(),
  includeRejected: z
    .union([z.literal('true'), z.literal('false')])
    .transform((v) => v === 'true')
    .optional(),
  includeArchived: z
    .union([z.literal('true'), z.literal('false')])
    .transform((v) => v === 'true')
    .optional(),
  onlyArchived: z
    .union([z.literal('true'), z.literal('false')])
    .transform((v) => v === 'true')
    .optional(),
  participating: z
    .union([z.literal('true'), z.literal('false')])
    .transform((v) => v === 'true')
    .optional(),
  mine: z
    .union([z.literal('true'), z.literal('false')])
    .transform((v) => v === 'true')
    .optional(),
});

export type MeetingMode = z.infer<typeof meetingModeSchema>;
export type MeetingStatus = z.infer<typeof meetingStatusSchema>;
export type MeetingDecision = z.infer<typeof meetingDecisionSchema>;
export type ArrivalStatus = z.infer<typeof arrivalStatusSchema>;
export type CreateMeetingInput = z.infer<typeof createMeetingSchema>;
export type UpdateMeetingInput = z.infer<typeof updateMeetingSchema>;
export type RespondToMeetingInput = z.infer<typeof respondToMeetingSchema>;
export type EndorseParticipantInput = z.infer<typeof endorseParticipantSchema>;
export type UpdateArrivalStatusInput = z.infer<typeof updateArrivalStatusSchema>;
export type ParticipantSummary = z.infer<typeof participantSummarySchema>;
export type CommentAuthorRole = z.infer<typeof commentAuthorRoleSchema>;
export type CreateMeetingCommentInput = z.infer<typeof createMeetingCommentSchema>;
export type MeetingComment = z.infer<typeof meetingCommentSchema>;
export type CreateChatMessageInput = z.infer<typeof createChatMessageSchema>;
export type MeetingChatMessage = z.infer<typeof meetingChatMessageSchema>;
export type MeetingSummary = z.infer<typeof meetingSummarySchema>;
export type MeetingDetails = z.infer<typeof meetingDetailsSchema>;
