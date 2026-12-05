import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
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
  resolveUserRole,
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
const OAUTH_STATE_COOKIE = 'together_oauth_state';

const googleOAuthStatusRoute = createRoute({
  method: 'get',
  path: '/google/status',
  tags: ['Auth'],
  summary: 'Informacja czy logowanie przez Google OAuth jest skonfigurowane',
  responses: {
    200: {
      description: 'Status integracji Google OAuth',
      content: { 'application/json': { schema: z.object({ enabled: z.boolean() }) } },
    },
  },
});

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
      role: resolveUserRole(body.email),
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

  router.openapi(googleOAuthStatusRoute, (c) => {
    const enabled = Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET);
    return c.json({ enabled }, 200);
  });

  router.get('/google', (c) => {
    const clientId = c.env.GOOGLE_CLIENT_ID;
    const clientSecret = c.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return c.json(
        {
          error: 'GOOGLE_OAUTH_NOT_CONFIGURED',
          message: 'Logowanie przez Google nie jest skonfigurowane na tym serwerze.',
        },
        503,
      );
    }

    const state = generateOpaqueToken();
    const isSecure = c.req.url.startsWith('https://');
    setCookie(c, OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'Lax',
      path: '/',
      maxAge: 600,
    });

    const origin = new URL(c.req.url).origin;
    const redirectUri = `${origin}/api/v1/auth/google/callback`;
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('prompt', 'select_account');

    return c.redirect(authUrl.toString(), 302);
  });

  router.get('/google/callback', async (c) => {
    const clientId = c.env.GOOGLE_CLIENT_ID;
    const clientSecret = c.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return c.json(
        {
          error: 'GOOGLE_OAUTH_NOT_CONFIGURED',
          message: 'Logowanie przez Google nie jest skonfigurowane.',
        },
        503,
      );
    }

    const oauthError = c.req.query('error');
    const code = c.req.query('code');
    const state = c.req.query('state');
    const expectedState = getCookie(c, OAUTH_STATE_COOKIE);
    deleteCookie(c, OAUTH_STATE_COOKIE, { path: '/' });

    const appUrl = (c.env.APP_URL || new URL(c.req.url).origin).replace(/\/$/, '');

    if (oauthError) {
      return c.redirect(`${appUrl}/login?oauthError=cancelled`, 302);
    }

    if (!code || !state || !expectedState || state !== expectedState) {
      return c.json(
        {
          error: 'INVALID_OAUTH_STATE',
          message: 'Nieprawidłowy lub wygasły parametr state Google OAuth.',
        },
        400,
      );
    }

    const origin = new URL(c.req.url).origin;
    const redirectUri = `${origin}/api/v1/auth/google/callback`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return c.redirect(`${appUrl}/login?oauthError=token_exchange`, 302);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return c.redirect(`${appUrl}/login?oauthError=token_exchange`, 302);
    }

    const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userInfoRes.ok) {
      return c.redirect(`${appUrl}/login?oauthError=userinfo`, 302);
    }

    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      given_name?: string;
      family_name?: string;
      name?: string;
    };

    const googleSub = profile.sub?.trim();
    const email = profile.email?.trim().toLowerCase();
    if (!googleSub || !email) {
      return c.redirect(`${appUrl}/login?oauthError=missing_email`, 302);
    }

    const db = c.get('db');
    const now = new Date().toISOString();

    let userRow = await db.select().from(users).where(eq(users.googleId, googleSub)).get();
    if (!userRow) {
      userRow = await db.select().from(users).where(eq(users.email, email)).get();
    }

    let userId: string;
    let isNewUser = false;

    if (userRow) {
      userId = userRow.id;
      await db
        .update(users)
        .set({
          googleId: googleSub,
          emailVerified: true,
          role: resolveUserRole(email, userRow.role),
          updatedAt: now,
        })
        .where(eq(users.id, userRow.id));
    } else {
      isNewUser = true;
      userId = crypto.randomUUID();
      const firstName =
        profile.given_name?.trim() ||
        profile.name?.trim().split(/\s+/)[0] ||
        email.split('@')[0] ||
        'Użytkownik';
      const lastName =
        profile.family_name?.trim() ||
        profile.name?.trim().split(/\s+/).slice(1).join(' ') ||
        '';
      const displayNameMode = lastName ? 'FULL_NAME' : 'FIRST_NAME';
      const displayName = formatUserDisplayName({
        firstName,
        lastName,
        nickname: null,
        displayNameMode,
      });
      const randomPasswordHash = await hashPassword(generateOpaqueToken());

      await db.insert(users).values({
        id: userId,
        email,
        emailVerified: true,
        role: resolveUserRole(email),
        googleId: googleSub,
        passwordHash: randomPasswordHash,
        firstName,
        lastName,
        nickname: null,
        displayNameMode,
        displayName,
        notificationsEnabled: true,
        commentNotificationsEnabled: true,
        notificationRadiusKm: 10,
        notificationCategories: '[]',
        homeLat: null,
        homeLng: null,
        homeLocationLabel: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    const sessionToken = await signSessionToken(userId, c.env.JWT_SECRET);
    setAuthCookie(c, sessionToken);

    return c.redirect(`${appUrl}${isNewUser ? '/settings' : '/'}`, 302);
  });

  return router;
}
