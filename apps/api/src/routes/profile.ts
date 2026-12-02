import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import {
  changePasswordSchema,
  formatUserDisplayName,
  updateProfileSchema,
  uploadAvatarSchema,
  userProfileSchema,
} from '@together/shared';
import { users } from '../db/schema.js';
import { decodeAvatarDataUrl } from '../lib/avatar.js';
import { hashPassword, verifyPassword } from '../lib/crypto.js';
import { requireAuthMiddleware, toUserProfile } from '../lib/jwt.js';
import type { AppBindings } from '../types.js';

const errorSchema = z.object({
  error: z.string(),
  message: z.string(),
});

const updateProfileRoute = createRoute({
  method: 'patch',
  path: '/me/profile',
  tags: ['Profile'],
  summary: 'Aktualizacja imienia lub pseudonimu (adres e-mail jest niezmienialny)',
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
  summary: 'Wgranie własnego awatara (PNG / JPEG / WebP jako data URL, przeskalowany po stronie klienta)',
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
