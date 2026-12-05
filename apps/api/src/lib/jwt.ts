import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { sign, verify } from 'hono/jwt';
import { eq } from 'drizzle-orm';
import {
  meetingCategorySchema,
  type MeetingCategory,
  type UserProfile,
  type UserRole,
} from '@together/shared';
import { users, type UserRow } from '../db/schema.js';
import type { AppBindings } from '../types.js';
import { buildAvatarUrl } from './avatar.js';

export const AUTH_COOKIE_NAME = 'together_session';
export const ADMIN_EMAIL = 'k.wasilewski92@gmail.com';
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export function resolveUserRole(
  email: string | null | undefined,
  storedRole?: string | null,
): UserRole {
  if (email && email.trim().toLowerCase() === ADMIN_EMAIL) {
    return 'ADMIN';
  }
  return storedRole === 'ADMIN' ? 'ADMIN' : 'USER';
}

export function isAdminRow(email: string | null | undefined, storedRole?: string | null): boolean {
  return resolveUserRole(email, storedRole) === 'ADMIN';
}

export function parseNotificationCategories(raw: string | null | undefined): MeetingCategory[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is MeetingCategory =>
      meetingCategorySchema.safeParse(item).success,
    );
  } catch {
    return [];
  }
}

export function parseStringList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  } catch {
    return [];
  }
}

export function toUserProfile(row: UserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    emailVerified: Boolean(row.emailVerified),
    role: resolveUserRole(row.email, row.role),
    firstName: row.firstName || row.displayName,
    lastName: row.lastName,
    nickname: row.nickname ?? null,
    displayNameMode: row.displayNameMode,
    displayName: row.displayName,
    avatarUrl: buildAvatarUrl(row.id, row.avatarUpdatedAt),
    bio: row.bio ?? '',
    interests: parseStringList(row.interests),
    age: row.age ?? null,
    notificationsEnabled: Boolean(row.notificationsEnabled),
    commentNotificationsEnabled: Boolean(row.commentNotificationsEnabled),
    notificationRadiusKm: row.notificationRadiusKm,
    notificationCategories: parseNotificationCategories(row.notificationCategories),
    homeLat: row.homeLat ?? null,
    homeLng: row.homeLng ?? null,
    homeLocationLabel: row.homeLocationLabel ?? null,
    createdAt: row.createdAt,
  };
}

export async function signSessionToken(userId: string, secret: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return sign(
    {
      sub: userId,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    },
    secret,
    'HS256',
  );
}

export function setAuthCookie(c: Context<AppBindings>, token: string): void {
  const isSecure = c.req.url.startsWith('https://');
  setCookie(c, AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'Lax',
    path: '/',
    maxAge: TOKEN_TTL_SECONDS,
  });
}

export function clearAuthCookie(c: Context<AppBindings>): void {
  deleteCookie(c, AUTH_COOKIE_NAME, { path: '/' });
}

function extractToken(c: Context<AppBindings>): string | null {
  const authHeader = c.req.header('Authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) return bearer;
  }
  const cookieToken = getCookie(c, AUTH_COOKIE_NAME);
  return cookieToken ?? null;
}

export const attachUserMiddleware: MiddlewareHandler<AppBindings> = async (c, next) => {
  c.set('user', null);
  const token = extractToken(c);
  if (token) {
    try {
      const payload = await verify(token, c.env.JWT_SECRET, 'HS256');
      const userId = typeof payload.sub === 'string' ? payload.sub : null;
      if (userId) {
        const db = c.get('db');
        const found = await db.select().from(users).where(eq(users.id, userId)).get();
        if (found) {
          c.set('user', toUserProfile(found));
        }
      }
    } catch {
      // Invalid or expired token -> treat as anonymous
    }
  }
  await next();
};

export const requireAuthMiddleware: MiddlewareHandler<AppBindings> = async (c, next) => {
  const user = c.get('user');
  if (!user) {
    return c.json(
      {
        error: 'UNAUTHORIZED',
        message: 'Musisz być zalogowany, aby wykonać tę operację.',
      },
      401,
    );
  }
  await next();
};

export const requireAdminMiddleware: MiddlewareHandler<AppBindings> = async (c, next) => {
  const user = c.get('user');
  if (!user) {
    return c.json(
      {
        error: 'UNAUTHORIZED',
        message: 'Musisz być zalogowany, aby wykonać tę operację.',
      },
      401,
    );
  }
  if (user.role !== 'ADMIN') {
    return c.json(
      {
        error: 'FORBIDDEN',
        message: 'Ta operacja jest dostępna wyłącznie dla administratora.',
      },
      403,
    );
  }
  await next();
};
