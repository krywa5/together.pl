import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { updateSettingsSchema, userProfileSchema } from '@together/shared';
import { users } from '../db/schema.js';
import { requireAuthMiddleware, toUserProfile } from '../lib/jwt.js';
import type { AppBindings } from '../types.js';

const errorSchema = z.object({
  error: z.string(),
  message: z.string(),
});

const getSettingsRoute = createRoute({
  method: 'get',
  path: '/me/settings',
  tags: ['Settings'],
  summary: 'Pobranie ustawień powiadomień i lokalizacji użytkownika',
  middleware: [requireAuthMiddleware],
  responses: {
    200: {
      description: 'Aktualny profil z ustawieniami powiadomień',
      content: { 'application/json': { schema: userProfileSchema } },
    },
    401: {
      description: 'Brak autoryzacji',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const updateSettingsRoute = createRoute({
  method: 'patch',
  path: '/me/settings',
  tags: ['Settings'],
  summary: 'Aktualizacja ustawień powiadomień (wł./wył., promień 0–100 km, lokalizacja bazowa)',
  middleware: [requireAuthMiddleware],
  request: {
    body: {
      required: true,
      content: {
        'application/json': { schema: updateSettingsSchema },
      },
    },
  },
  responses: {
    200: {
      description: 'Zaktualizowany profil z ustawieniami',
      content: { 'application/json': { schema: userProfileSchema } },
    },
    401: {
      description: 'Brak autoryzacji',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

export function createSettingsRouter() {
  const router = new OpenAPIHono<AppBindings>();

  router.openapi(getSettingsRoute, (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }
    return c.json(user, 200);
  });

  router.openapi(updateSettingsRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }

    const body = c.req.valid('json');
    const db = c.get('db');
    const now = new Date().toISOString();

    await db
      .update(users)
      .set({
        notificationsEnabled: body.notificationsEnabled,
        commentNotificationsEnabled: body.commentNotificationsEnabled ?? true,
        notificationRadiusKm: body.notificationRadiusKm,
        notificationCategories: JSON.stringify(body.notificationCategories ?? []),
        homeLat: body.homeLat,
        homeLng: body.homeLng,
        homeLocationLabel: body.homeLocationLabel,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    const updated = await db.select().from(users).where(eq(users.id, user.id)).get();
    if (!updated) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Nie znaleziono użytkownika.' }, 401);
    }

    return c.json(toUserProfile(updated), 200);
  });

  return router;
}
