import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import {
  authResponseSchema,
  formatUserDisplayName,
  loginSchema,
  registerSchema,
  userProfileSchema,
} from '@together/shared';
import { users } from '../db/schema.js';
import { hashPassword, verifyPassword } from '../lib/crypto.js';
import {
  clearAuthCookie,
  requireAuthMiddleware,
  setAuthCookie,
  signSessionToken,
  toUserProfile,
} from '../lib/jwt.js';
import type { AppBindings } from '../types.js';

const errorSchema = z.object({
  error: z.string(),
  message: z.string(),
});

const registerRoute = createRoute({
  method: 'post',
  path: '/register',
  tags: ['Auth'],
  summary: 'Rejestracja nowego konta',
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: registerSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: 'Konto zostało utworzone',
      content: { 'application/json': { schema: authResponseSchema } },
    },
    409: {
      description: 'Konto z tym adresem e-mail już istnieje',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const loginRoute = createRoute({
  method: 'post',
  path: '/login',
  tags: ['Auth'],
  summary: 'Logowanie do istniejącego konta',
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: loginSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Zalogowano pomyślnie',
      content: { 'application/json': { schema: authResponseSchema } },
    },
    401: {
      description: 'Błędne dane logowania',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const logoutRoute = createRoute({
  method: 'post',
  path: '/logout',
  tags: ['Auth'],
  summary: 'Wylogowanie (czyszczenie ciasteczka sesji)',
  responses: {
    200: {
      description: 'Wylogowano',
      content: {
        'application/json': { schema: z.object({ ok: z.boolean() }) },
      },
    },
  },
});

const meRoute = createRoute({
  method: 'get',
  path: '/me',
  tags: ['Auth'],
  summary: 'Pobranie profilu zalogowanego użytkownika',
  middleware: [requireAuthMiddleware],
  responses: {
    200: {
      description: 'Profil użytkownika',
      content: { 'application/json': { schema: userProfileSchema } },
    },
    401: {
      description: 'Brak autoryzacji',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

export function createAuthRouter() {
  const router = new OpenAPIHono<AppBindings>();

  router.openapi(registerRoute, async (c) => {
    const body = c.req.valid('json');
    const db = c.get('db');

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, body.email))
      .get();

    if (existing) {
      return c.json(
        {
          error: 'EMAIL_TAKEN',
          message: 'Konto z tym adresem e-mail już istnieje.',
        },
        409,
      );
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const passwordHash = await hashPassword(body.password);
    const nickname = body.nickname ?? null;
    const displayNameMode = body.displayNameMode ?? 'FULL_NAME';
    const displayName = formatUserDisplayName({
      firstName: body.firstName,
      lastName: body.lastName,
      nickname,
      displayNameMode,
    });

    await db.insert(users).values({
      id,
      email: body.email,
      passwordHash,
      firstName: body.firstName,
      lastName: body.lastName,
      nickname,
      displayNameMode,
      displayName,
      notificationsEnabled: true,
      notificationRadiusKm: 10,
      notificationCategories: '[]',
      homeLat: null,
      homeLng: null,
      homeLocationLabel: null,
      createdAt: now,
      updatedAt: now,
    });

    const created = await db.select().from(users).where(eq(users.id, id)).get();
    if (!created) {
      throw new Error('Failed to load newly created user');
    }

    const token = await signSessionToken(id, c.env.JWT_SECRET);
    setAuthCookie(c, token);

    return c.json({ user: toUserProfile(created), token }, 201);
  });

  router.openapi(loginRoute, async (c) => {
    const body = c.req.valid('json');
    const db = c.get('db');

    const userRow = await db
      .select()
      .from(users)
      .where(eq(users.email, body.email))
      .get();

    if (!userRow) {
      return c.json(
        {
          error: 'INVALID_CREDENTIALS',
          message: 'Nieprawidłowy adres e-mail lub hasło.',
        },
        401,
      );
    }

    const valid = await verifyPassword(body.password, userRow.passwordHash);
    if (!valid) {
      return c.json(
        {
          error: 'INVALID_CREDENTIALS',
          message: 'Nieprawidłowy adres e-mail lub hasło.',
        },
        401,
      );
    }

    const token = await signSessionToken(userRow.id, c.env.JWT_SECRET);
    setAuthCookie(c, token);

    return c.json({ user: toUserProfile(userRow), token }, 200);
  });

  router.openapi(logoutRoute, (c) => {
    clearAuthCookie(c);
    return c.json({ ok: true }, 200);
  });

  router.openapi(meRoute, (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json(
        { error: 'UNAUTHORIZED', message: 'Brak aktywnej sesji.' },
        401,
      );
    }
    return c.json(user, 200);
  });

  return router;
}
