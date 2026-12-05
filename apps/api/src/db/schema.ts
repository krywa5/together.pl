import { sqliteTable, text, integer, real, index, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    emailVerified: integer('email_verified', { mode: 'boolean' })
      .notNull()
      .default(false),
    role: text('role', { enum: ['USER', 'ADMIN'] })
      .notNull()
      .default('USER'),
    googleId: text('google_id'),
    passwordHash: text('password_hash').notNull(),
    firstName: text('first_name').notNull().default(''),
    lastName: text('last_name').notNull().default(''),
    nickname: text('nickname'),
    displayNameMode: text('display_name_mode', {
      enum: ['FIRST_NAME', 'FULL_NAME', 'NICKNAME', 'FIRST_NAME_AND_NICKNAME'],
    })
      .notNull()
      .default('FULL_NAME'),
    displayName: text('display_name').notNull(),
    notificationsEnabled: integer('notifications_enabled', { mode: 'boolean' })
      .notNull()
      .default(true),
    commentNotificationsEnabled: integer('comment_notifications_enabled', { mode: 'boolean' })
      .notNull()
      .default(true),
    notificationRadiusKm: integer('notification_radius_km').notNull().default(10),
    notificationCategories: text('notification_categories').notNull().default('[]'),
    homeLat: real('home_lat'),
    homeLng: real('home_lng'),
    homeLocationLabel: text('home_location_label'),
    avatarData: text('avatar_data'),
    avatarUpdatedAt: text('avatar_updated_at'),
    bio: text('bio').notNull().default(''),
    interests: text('interests').notNull().default('[]'),
    age: integer('age'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('users_email_unique').on(table.email),
    uniqueIndex('users_google_id_unique').on(table.googleId),
    index('users_notify_geo_idx').on(table.notificationsEnabled, table.homeLat, table.homeLng),
  ],
);

export const meetings = sqliteTable(
  'meetings',
  {
    id: text('id').primaryKey(),
    creatorId: text('creator_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    mode: text('mode', { enum: ['NOW', 'SCHEDULED'] }).notNull(),
    category: text('category', {
      enum: ['WALK', 'COFFEE', 'SPORT', 'BOARD_GAMES', 'COWORKING', 'CULTURE', 'OTHER'],
    })
      .notNull()
      .default('OTHER'),
    startsAt: text('starts_at').notNull(),
    durationMinutes: integer('duration_minutes'),
    lat: real('lat').notNull(),
    lng: real('lng').notNull(),
    locationName: text('location_name').notNull(),
    maxParticipants: integer('max_participants'),
    ageMin: integer('age_min'),
    ageMax: integer('age_max'),
    status: text('status', { enum: ['OPEN', 'FULL', 'CANCELLED'] })
      .notNull()
      .default('OPEN'),
    reminderSentAt: text('reminder_sent_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('meetings_status_geo_idx').on(table.status, table.lat, table.lng),
    index('meetings_starts_at_idx').on(table.startsAt),
  ],
);

export const meetingResponses = sqliteTable(
  'meeting_responses',
  {
    id: text('id').primaryKey(),
    meetingId: text('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    decision: text('decision', { enum: ['ACCEPTED', 'REJECTED'] }).notNull(),
    arrivalStatus: text('arrival_status', { enum: ['ON_THE_WAY', 'ARRIVED', 'LATE'] }),
    arrivalEtaMinutes: integer('arrival_eta_minutes'),
    arrivalUpdatedAt: text('arrival_updated_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('meeting_responses_unique').on(table.meetingId, table.userId),
    index('meeting_responses_user_idx').on(table.userId, table.decision),
  ],
);

export const meetingComments = sqliteTable(
  'meeting_comments',
  {
    id: text('id').primaryKey(),
    meetingId: text('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('meeting_comments_meeting_created_idx').on(table.meetingId, table.createdAt),
  ],
);

export const meetingChatMessages = sqliteTable(
  'meeting_chat_messages',
  {
    id: text('id').primaryKey(),
    meetingId: text('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('meeting_chat_meeting_created_idx').on(table.meetingId, table.createdAt),
  ],
);

export const meetingEndorsements = sqliteTable(
  'meeting_endorsements',
  {
    id: text('id').primaryKey(),
    meetingId: text('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'cascade' }),
    fromUserId: text('from_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    toUserId: text('to_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('meeting_endorsements_unique').on(
      table.meetingId,
      table.fromUserId,
      table.toUserId,
    ),
    index('meeting_endorsements_to_user_idx').on(table.toUserId),
  ],
);

export const meetingWaitlist = sqliteTable(
  'meeting_waitlist',
  {
    id: text('id').primaryKey(),
    meetingId: text('meeting_id')
      .notNull()
      .references(() => meetings.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('meeting_waitlist_unique').on(table.meetingId, table.userId),
    index('meeting_waitlist_meeting_idx').on(table.meetingId, table.createdAt),
  ],
);

export const reports = sqliteTable(
  'reports',
  {
    id: text('id').primaryKey(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: text('target_type', { enum: ['MEETING', 'COMMENT', 'USER'] }).notNull(),
    targetId: text('target_id').notNull(),
    reason: text('reason', {
      enum: ['SPAM', 'HARASSMENT', 'INAPPROPRIATE', 'FAKE', 'OTHER'],
    }).notNull(),
    details: text('details').notNull().default(''),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('reports_target_idx').on(table.targetType, table.targetId)],
);

export const userBlocks = sqliteTable(
  'user_blocks',
  {
    id: text('id').primaryKey(),
    blockerId: text('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('user_blocks_unique').on(table.blockerId, table.blockedId),
    index('user_blocks_blocked_idx').on(table.blockedId),
  ],
);

export const authTokens = sqliteTable(
  'auth_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    type: text('type', { enum: ['EMAIL_VERIFY', 'PASSWORD_RESET'] }).notNull(),
    expiresAt: text('expires_at').notNull(),
    usedAt: text('used_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('auth_tokens_hash_unique').on(table.tokenHash),
    index('auth_tokens_user_type_idx').on(table.userId, table.type),
  ],
);

export const emailLogs = sqliteTable(
  'email_logs',
  {
    id: text('id').primaryKey(),
    toEmail: text('to_email').notNull(),
    subject: text('subject').notNull(),
    bodyText: text('body_text').notNull(),
    kind: text('kind', {
      enum: [
        'NEARBY_MEETING',
        'PARTICIPANT_JOINED',
        'PARTICIPANT_LEFT',
        'MEETING_UPDATED',
        'MEETING_CANCELLED',
        'NEW_COMMENT',
        'MEETING_REMINDER',
        'WAITLIST_SPOT_OPEN',
        'CONTENT_REPORTED',
        'EMAIL_VERIFICATION',
        'PASSWORD_RESET',
      ],
    }).notNull(),
    status: text('status', { enum: ['LOGGED', 'SENT', 'FAILED'] }).notNull(),
    error: text('error'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('email_logs_created_idx').on(table.createdAt)],
);

export const pushSubscriptions = sqliteTable(
  'push_subscriptions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('push_subscriptions_endpoint_unique').on(table.endpoint),
    index('push_subscriptions_user_idx').on(table.userId),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type MeetingRow = typeof meetings.$inferSelect;
export type MeetingResponseRow = typeof meetingResponses.$inferSelect;
export type MeetingCommentRow = typeof meetingComments.$inferSelect;
export type EmailLogRow = typeof emailLogs.$inferSelect;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
