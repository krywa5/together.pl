import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { and, eq, isNull } from 'drizzle-orm';
import {
  authResponseSchema,
  forgotPasswordSchema,
  formatUserDisplayName,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  userProfileSchema,
  verifyEmailSchema,
} from '@together/shared';
import { authTokens, users } from '../db/schema.js';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '../lib/crypto.js';
import {
  clearAuthCookie,
  requireAuthMiddleware,
  setAuthCookie,
  signSessionToken,
  toUserProfile,
} from '../lib/jwt.js';
import {
  buildEmailVerificationEmail,
  buildPasswordResetEmail,
} from '../services/email.js';
import type { AppBindings } from '../types.js';

const errorSchema = z.object({
  error: z.string(),
  message: z.string(),
});

const okSchema = z.object({ ok: z.boolean() });

const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1h

const registerRoute = createRoute({
  method: 'post',
  path: '/register',
  tags: ['Auth'],
  summary: 'Rejestracja nowego konta i wysłanie linku weryfikacyjnego e-mail',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: registerSchema } },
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
      content: { 'application/json': { schema: loginSchema } },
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
      content: { 'application/json': { schema: okSchema } },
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

const verifyEmailRoute = createRoute({
  method: 'post',
  path: '/verify-email',
  tags: ['Auth'],
  summary: 'Weryfikacja adresu e-mail za pomocą tokenu z wiadomości',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: verifyEmailSchema } },
    },
  },
  responses: {
    200: {
      description: 'Adres e-mail zweryfikowany',
      content: { 'application/json': { schema: okSchema } },
    },
    400: {
      description: 'Nieprawidłowy lub wygasły link weryfikacyjny',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const resendVerificationRoute = createRoute({
  method: 'post',
  path: '/resend-verification',
  tags: ['Auth'],
  summary: 'Ponowne wysłanie linku weryfikacyjnego dla zalogowanego użytkownika',
  middleware: [requireAuthMiddleware],
  responses: {
    200: {
      description: 'Link został wysłany',
      content: { 'application/json': { schema: okSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const forgotPasswordRoute = createRoute({
  method: 'post',
  path: '/forgot-password',
  tags: ['Auth'],
  summary: 'Wysłanie linku do zresetowania hasła na podany adres e-mail',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: forgotPasswordSchema } },
    },
  },
  responses: {
    200: {
      description: 'Jeśli konto istnieje, wysłano wiadomość z instrukcją resetu',
      content: { 'application/json': { schema: okSchema } },
    },
  },
});

const resetPasswordRoute = createRoute({
  method: 'post',
  path: '/reset-password',
  tags: ['Auth'],
  summary: 'Ustawienie nowego hasła za pomocą tokenu resetującego',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: resetPasswordSchema } },
    },
  },
  responses: {
    200: {
      description: 'Hasło zostało zresetowane',
      content: { 'application/json': { schema: okSchema } },
    },
    400: {
      description: 'Nieprawidłowy lub wygasły token resetujący',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

export interface AuthRouterOptions {
  awaitNotifications?: boolean;
}

export function createAuthRouter(options: AuthRouterOptions = {}) {
  const router = new OpenAPIHono<AppBindings>();

  async function issueAuthToken(
    db: AppBindings['Variables']['db'],
    userId: string,
    type: 'EMAIL_VERIFY' | 'PASSWORD_RESET',
    ttlMs: number,
  ): Promise<string> {
    const rawToken = generateOpaqueToken();
    const tokenHash = await sha256Hex(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs).toISOString();

    await db.insert(authTokens).values({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      type,
      expiresAt,
      usedAt: null,
      createdAt: now.toISOString(),
    });

    return rawToken;
  }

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
      emailVerified: false,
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

    const rawVerifyToken = await issueAuthToken(db, id, 'EMAIL_VERIFY', EMAIL_VERIFY_TTL_MS);
    const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
    const verifyEmailTask = c.get('emailService').send(
      buildEmailVerificationEmail({
        recipientEmail: created.email,
        recipientName: created.displayName,
        token: rawVerifyToken,
        appUrl,
      }),
    );

    if (options.awaitNotifications) {
      await verifyEmailTask;
    } else {
      try {
        c.executionCtx.waitUntil(verifyEmailTask);
      } catch {
        await verifyEmailTask;
      }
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

  router.openapi(verifyEmailRoute, async (c) => {
    const { token } = c.req.valid('json');
    const db = c.get('db');
    const tokenHash = await sha256Hex(token);

    const record = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.type, 'EMAIL_VERIFY'),
          isNull(authTokens.usedAt),
        ),
      )
      .get();

    if (!record || new Date(record.expiresAt).getTime() <= Date.now()) {
      return c.json(
        {
          error: 'INVALID_TOKEN',
          message: 'Link weryfikacyjny jest nieprawidłowy lub wygasł.',
        },
        400,
      );
    }

    const now = new Date().toISOString();
    await db
      .update(users)
      .set({ emailVerified: true, updatedAt: now })
      .where(eq(users.id, record.userId));
    await db
      .update(authTokens)
      .set({ usedAt: now })
      .where(eq(authTokens.id, record.id));

    return c.json({ ok: true }, 200);
  });

  router.openapi(resendVerificationRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }
    if (user.emailVerified) {
      return c.json({ ok: true }, 200);
    }

    const db = c.get('db');
    const rawVerifyToken = await issueAuthToken(db, user.id, 'EMAIL_VERIFY', EMAIL_VERIFY_TTL_MS);
    const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
    const task = c.get('emailService').send(
      buildEmailVerificationEmail({
        recipientEmail: user.email,
        recipientName: user.displayName,
        token: rawVerifyToken,
        appUrl,
      }),
    );

    if (options.awaitNotifications) {
      await task;
    } else {
      try {
        c.executionCtx.waitUntil(task);
      } catch {
        await task;
      }
    }

    return c.json({ ok: true }, 200);
  });

  router.openapi(forgotPasswordRoute, async (c) => {
    const { email } = c.req.valid('json');
    const db = c.get('db');
    const userRow = await db.select().from(users).where(eq(users.email, email)).get();

    if (userRow) {
      const rawResetToken = await issueAuthToken(
        db,
        userRow.id,
        'PASSWORD_RESET',
        PASSWORD_RESET_TTL_MS,
      );
      const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
      const task = c.get('emailService').send(
        buildPasswordResetEmail({
          recipientEmail: userRow.email,
          recipientName: userRow.displayName,
          token: rawResetToken,
          appUrl,
        }),
      );

      if (options.awaitNotifications) {
        await task;
      } else {
        try {
          c.executionCtx.waitUntil(task);
        } catch {
          await task;
        }
      }
    }

    // Always return 200 to prevent account enumeration
    return c.json({ ok: true }, 200);
  });

  router.openapi(resetPasswordRoute, async (c) => {
    const { token, newPassword } = c.req.valid('json');
    const db = c.get('db');
    const tokenHash = await sha256Hex(token);

    const record = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.type, 'PASSWORD_RESET'),
          isNull(authTokens.usedAt),
        ),
      )
      .get();

    if (!record || new Date(record.expiresAt).getTime() <= Date.now()) {
      return c.json(
        {
          error: 'INVALID_TOKEN',
          message: 'Link do resetu hasła jest nieprawidłowy lub wygasł.',
        },
        400,
      );
    }

    const now = new Date().toISOString();
    const passwordHash = await hashPassword(newPassword);
    await db
      .update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, record.userId));
    await db
      .update(authTokens)
      .set({ usedAt: now })
      .where(eq(authTokens.id, record.id));

    return c.json({ ok: true }, 200);
  });

  return router;
}
