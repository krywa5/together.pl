import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { and, eq, ne } from 'drizzle-orm';
import {
  changePasswordSchema,
  formatUserDisplayName,
  publicUserProfileSchema,
  updateProfileSchema,
  uploadAvatarSchema,
  userProfileSchema,
} from '@together/shared';
import { meetingEndorsements, meetingResponses, meetings, users } from '../db/schema.js';
import { buildAvatarUrl, decodeAvatarDataUrl } from '../lib/avatar.js';
import { hashPassword, verifyPassword } from '../lib/crypto.js';
import {
  parseStringList,
  requireAuthMiddleware,
  resolveUserRole,
  toUserProfile,
} from '../lib/jwt.js';
import type { AppBindings } from '../types.js';

const errorSchema = z.object({
  error: z.string(),
  message: z.string(),
});

const updateProfileRoute = createRoute({
  method: 'patch',
  path: '/me/profile',
  tags: ['Profile'],
  summary: 'Aktualizacja danych profilu (imię, nazwisko, pseudonim, bio, zainteresowania, wiek)',
  middleware: [requireAuthMiddleware],
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: updateProfileSchema } },
    },
  },
  responses: {
    200: {
      description: 'Zaktualizowany profil',
      content: { 'application/json': { schema: userProfileSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const changePasswordRoute = createRoute({
  method: 'post',
  path: '/me/password',
  tags: ['Profile'],
  summary: 'Zmiana hasła (wymaga podania obecnego hasła)',
  middleware: [requireAuthMiddleware],
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: changePasswordSchema } },
    },
  },
  responses: {
    200: {
      description: 'Hasło zostało zmienione',
      content: { 'application/json': { schema: z.object({ ok: z.boolean() }) } },
    },
    400: {
      description: 'Obecne hasło jest nieprawidłowe',
      content: { 'application/json': { schema: errorSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const uploadAvatarRoute = createRoute({
  method: 'put',
  path: '/me/avatar',
  tags: ['Profile'],
  summary: 'Wgranie własnego awatara (PNG / JPEG / WebP jako data URL)',
  middleware: [requireAuthMiddleware],
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: uploadAvatarSchema } },
    },
  },
  responses: {
    200: {
      description: 'Zaktualizowany profil z nowym awatarem',
      content: { 'application/json': { schema: userProfileSchema } },
    },
    400: {
      description: 'Nieprawidłowy plik obrazu',
      content: { 'application/json': { schema: errorSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const deleteAvatarRoute = createRoute({
  method: 'delete',
  path: '/me/avatar',
  tags: ['Profile'],
  summary: 'Usunięcie własnego awatara',
  middleware: [requireAuthMiddleware],
  responses: {
    200: {
      description: 'Zaktualizowany profil bez awatara',
      content: { 'application/json': { schema: userProfileSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const publicProfileRoute = createRoute({
  method: 'get',
  path: '/{id}/profile',
  tags: ['Profile'],
  summary: 'Publiczny profil użytkownika (bio, zainteresowania, wiek, statystyki spotkań)',
  request: {
    params: z.object({ id: z.string().min(1) }),
  },
  responses: {
    200: {
      description: 'Publiczny profil użytkownika',
      content: { 'application/json': { schema: publicUserProfileSchema } },
    },
    404: {
      description: 'Nie znaleziono użytkownika',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

export function createProfileRouter() {
  const router = new OpenAPIHono<AppBindings>();

  async function loadProfile(db: AppBindings['Variables']['db'], userId: string) {
    const row = await db.select().from(users).where(eq(users.id, userId)).get();
    return row ? toUserProfile(row) : null;
  }

  router.openapi(updateProfileRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const body = c.req.valid('json');
    const db = c.get('db');
    const nickname = body.nickname ?? null;
    const displayName = formatUserDisplayName({
      firstName: body.firstName,
      lastName: body.lastName,
      nickname,
      displayNameMode: body.displayNameMode,
    });

    await db
      .update(users)
      .set({
        firstName: body.firstName,
        lastName: body.lastName,
        nickname,
        displayNameMode: body.displayNameMode,
        displayName,
        bio: body.bio ?? '',
        interests: JSON.stringify(body.interests ?? []),
        age: body.age ?? null,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(users.id, user.id));

    const profile = await loadProfile(db, user.id);
    if (!profile) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Nie znaleziono użytkownika.' }, 401);
    }
    return c.json(profile, 200);
  });

  router.openapi(changePasswordRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { currentPassword, newPassword } = c.req.valid('json');
    const db = c.get('db');

    const row = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, user.id))
      .get();
    if (!row) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Nie znaleziono użytkownika.' }, 401);
    }

    const valid = await verifyPassword(currentPassword, row.passwordHash);
    if (!valid) {
      return c.json(
        {
          error: 'INVALID_CURRENT_PASSWORD',
          message: 'Obecne hasło jest nieprawidłowe.',
        },
        400,
      );
    }

    const passwordHash = await hashPassword(newPassword);
    await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date().toISOString() })
      .where(eq(users.id, user.id));

    return c.json({ ok: true }, 200);
  });

  router.openapi(uploadAvatarRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const { dataUrl } = c.req.valid('json');
    if (!decodeAvatarDataUrl(dataUrl)) {
      return c.json(
        {
          error: 'INVALID_AVATAR',
          message: 'Przesłany plik nie jest prawidłowym obrazem PNG, JPEG lub WebP.',
        },
        400,
      );
    }

    const db = c.get('db');
    const now = new Date().toISOString();
    await db
      .update(users)
      .set({ avatarData: dataUrl, avatarUpdatedAt: now, updatedAt: now })
      .where(eq(users.id, user.id));

    const profile = await loadProfile(db, user.id);
    if (!profile) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Nie znaleziono użytkownika.' }, 401);
    }
    return c.json(profile, 200);
  });

  router.openapi(deleteAvatarRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const db = c.get('db');
    await db
      .update(users)
      .set({ avatarData: null, avatarUpdatedAt: null, updatedAt: new Date().toISOString() })
      .where(eq(users.id, user.id));

    const profile = await loadProfile(db, user.id);
    if (!profile) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Nie znaleziono użytkownika.' }, 401);
    }
    return c.json(profile, 200);
  });

  router.openapi(publicProfileRoute, async (c) => {
    const { id } = c.req.valid('param');
    const db = c.get('db');
    const row = await db.select().from(users).where(eq(users.id, id)).get();
    if (!row) {
      return c.json({ error: 'NOT_FOUND', message: 'Nie znaleziono użytkownika.' }, 404);
    }

    const hosted = await db
      .select({ id: meetings.id })
      .from(meetings)
      .where(and(eq(meetings.creatorId, id), ne(meetings.status, 'CANCELLED')))
      .all();

    const attended = await db
      .select({ id: meetingResponses.id })
      .from(meetingResponses)
      .where(
        and(
          eq(meetingResponses.userId, id),
          eq(meetingResponses.decision, 'ACCEPTED'),
        ),
      )
      .all();

    const endorsements = await db
      .select({ id: meetingEndorsements.id })
      .from(meetingEndorsements)
      .where(eq(meetingEndorsements.toUserId, id))
      .all();

    const badges: string[] = [];
    if (row.emailVerified) badges.push('Zweryfikowany e-mail');
    if (endorsements.length >= 1 && hosted.length >= 1) badges.push('Sprawdzony organizator');
    if (endorsements.length >= 3) badges.push('Świetna atmosfera');
    if (hosted.length >= 3) badges.push('Aktywny organizator');
    if (attended.length >= 3) badges.push('Stały bywalec');

    return c.json(
      {
        id: row.id,
        displayName: row.displayName,
        role: resolveUserRole(row.email, row.role),
        avatarUrl: buildAvatarUrl(row.id, row.avatarUpdatedAt),
        bio: row.bio ?? '',
        interests: parseStringList(row.interests),
        age: row.age ?? null,
        emailVerified: Boolean(row.emailVerified),
        hostedCount: hosted.length,
        attendedCount: attended.length,
        endorsementsCount: endorsements.length,
        badges,
        createdAt: row.createdAt,
      },
      200,
    );
  });

  // Public avatar image endpoint (binary). The URL is versioned (?v=...), so it is cached forever.
  router.get('/:id/avatar', async (c) => {
    const db = c.get('db');
    const row = await db
      .select({ avatarData: users.avatarData })
      .from(users)
      .where(eq(users.id, c.req.param('id')))
      .get();

    const decoded = row?.avatarData ? decodeAvatarDataUrl(row.avatarData) : null;
    if (!decoded) {
      return c.json({ error: 'NOT_FOUND', message: 'Brak awatara.' }, 404);
    }

    return c.body(decoded.bytes as unknown as ArrayBuffer, 200, {
      'Content-Type': decoded.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
  });

  return router;
}
