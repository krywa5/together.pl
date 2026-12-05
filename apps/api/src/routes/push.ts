import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { and, eq } from 'drizzle-orm';
import {
  pushConfigResponseSchema,
  pushSubscriptionInputSchema,
  pushTestResponseSchema,
  pushUnsubscribeInputSchema,
} from '@together/shared';
import { pushSubscriptions } from '../db/schema.js';
import { requireAuthMiddleware } from '../lib/jwt.js';
import type { AppBindings } from '../types.js';

const getPushConfigRoute = createRoute({
  method: 'get',
  path: '/config',
  tags: ['Push'],
  responses: {
    200: {
      description: 'Status i klucz publiczny VAPID dla powiadomień Web Push',
      content: {
        'application/json': {
          schema: pushConfigResponseSchema,
        },
      },
    },
  },
});

const subscribePushRoute = createRoute({
  method: 'post',
  path: '/subscribe',
  tags: ['Push'],
  middleware: [requireAuthMiddleware] as const,
  request: {
    body: {
      content: {
        'application/json': {
          schema: pushSubscriptionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Subskrypcja Web Push została zapisana',
      content: {
        'application/json': {
          schema: z.object({ subscribed: z.boolean(), subscriptionCount: z.number().int() }),
        },
      },
    },
    503: {
      description: 'Powiadomienia Push nie są skonfigurowane na serwerze',
      content: {
        'application/json': {
          schema: z.object({ error: z.string(), message: z.string() }),
        },
      },
    },
  },
});

const unsubscribePushRoute = createRoute({
  method: 'post',
  path: '/unsubscribe',
  tags: ['Push'],
  middleware: [requireAuthMiddleware] as const,
  request: {
    body: {
      content: {
        'application/json': {
          schema: pushUnsubscribeInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Subskrypcja Web Push została usunięta',
      content: {
        'application/json': {
          schema: z.object({ unsubscribed: z.boolean(), subscriptionCount: z.number().int() }),
        },
      },
    },
  },
});

const sendTestPushRoute = createRoute({
  method: 'post',
  path: '/test',
  tags: ['Push'],
  middleware: [requireAuthMiddleware] as const,
  responses: {
    200: {
      description: 'Wysłano testowe powiadomienie Web Push',
      content: {
        'application/json': {
          schema: pushTestResponseSchema,
        },
      },
    },
    503: {
      description: 'Powiadomienia Push nie są skonfigurowane na serwerze',
      content: {
        'application/json': {
          schema: z.object({ error: z.string(), message: z.string() }),
        },
      },
    },
  },
});

export function createPushRouter() {
  const router = new OpenAPIHono<AppBindings>();

  router.openapi(getPushConfigRoute, async (c) => {
    const pushService = c.get('pushService');
    const user = c.get('user');
    let subscriptionCount = 0;

    if (user) {
      const rows = await c
        .get('db')
        .select({ id: pushSubscriptions.id })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.userId, user.id))
        .all();
      subscriptionCount = rows.length;
    }

    return c.json(
      {
        enabled: pushService.enabled,
        publicKey: pushService.publicKey,
        subscriptionCount,
      },
      200,
    );
  });

  router.openapi(subscribePushRoute, async (c) => {
    const pushService = c.get('pushService');
    if (!pushService.enabled) {
      return c.json(
        {
          error: 'PUSH_NOT_CONFIGURED',
          message: 'Powiadomienia Push nie są jeszcze skonfigurowane na serwerze (brak kluczy VAPID).',
        },
        503,
      );
    }

    const user = c.get('user')!;
    const db = c.get('db');
    const body = c.req.valid('json');
    const now = new Date().toISOString();
    const userAgent = c.req.header('User-Agent')?.slice(0, 300) ?? null;

    const existing = await db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, body.endpoint))
      .get();

    if (existing) {
      await db
        .update(pushSubscriptions)
        .set({
          userId: user.id,
          p256dh: body.p256dh,
          auth: body.auth,
          userAgent,
          updatedAt: now,
        })
        .where(eq(pushSubscriptions.id, existing.id));
    } else {
      await db.insert(pushSubscriptions).values({
        id: crypto.randomUUID(),
        userId: user.id,
        endpoint: body.endpoint,
        p256dh: body.p256dh,
        auth: body.auth,
        userAgent,
        createdAt: now,
        updatedAt: now,
      });
    }

    const rows = await db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, user.id))
      .all();

    return c.json({ subscribed: true, subscriptionCount: rows.length }, 200);
  });

  router.openapi(unsubscribePushRoute, async (c) => {
    const user = c.get('user')!;
    const db = c.get('db');
    const body = c.req.valid('json');

    await db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.userId, user.id),
          eq(pushSubscriptions.endpoint, body.endpoint),
        ),
      );

    const rows = await db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, user.id))
      .all();

    return c.json({ unsubscribed: true, subscriptionCount: rows.length }, 200);
  });

  router.openapi(sendTestPushRoute, async (c) => {
    const pushService = c.get('pushService');
    if (!pushService.enabled) {
      return c.json(
        {
          error: 'PUSH_NOT_CONFIGURED',
          message: 'Powiadomienia Push nie są jeszcze skonfigurowane na serwerze.',
        },
        503,
      );
    }

    const user = c.get('user')!;
    const result = await pushService.sendToUsers([user.id], {
      title: 'together.pl — Test powiadomień',
      body: 'Świetnie! Powiadomienia Push działają poprawnie na tym urządzeniu.',
      url: '/settings',
      tag: 'together-push-test',
      urgency: 'high',
    });

    return c.json(result, 200);
  });

  return router;
}
