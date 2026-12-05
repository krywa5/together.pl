import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { and, desc, eq } from 'drizzle-orm';
import { blockedUserSummarySchema, createReportSchema } from '@together/shared';
import { reports, userBlocks, users } from '../db/schema.js';
import { buildAvatarUrl } from '../lib/avatar.js';
import { requireAuthMiddleware } from '../lib/jwt.js';
import type { AppBindings } from '../types.js';

const errorSchema = z.object({ error: z.string(), message: z.string() });
const okSchema = z.object({ ok: z.boolean() });

const createReportRoute = createRoute({
  method: 'post',
  path: '/reports',
  tags: ['Safety'],
  summary: 'Zgłoszenie spotkania, komentarza lub użytkownika',
  middleware: [requireAuthMiddleware],
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: createReportSchema } },
    },
  },
  responses: {
    201: {
      description: 'Zgłoszenie zostało przyjęte',
      content: { 'application/json': { schema: z.object({ id: z.string(), ok: z.boolean() }) } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const listBlocksRoute = createRoute({
  method: 'get',
  path: '/blocks',
  tags: ['Safety'],
  summary: 'Lista użytkowników zablokowanych przez zalogowanego użytkownika',
  middleware: [requireAuthMiddleware],
  responses: {
    200: {
      description: 'Lista zablokowanych użytkowników',
      content: {
        'application/json': { schema: z.object({ blocks: z.array(blockedUserSummarySchema) }) },
      },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const blockUserRoute = createRoute({
  method: 'post',
  path: '/blocks/{userId}',
  tags: ['Safety'],
  summary: 'Zablokowanie użytkownika',
  middleware: [requireAuthMiddleware],
  request: {
    params: z.object({ userId: z.string().min(1) }),
  },
  responses: {
    200: {
      description: 'Użytkownik zablokowany',
      content: { 'application/json': { schema: okSchema } },
    },
    400: {
      description: 'Nie można zablokować samego siebie',
      content: { 'application/json': { schema: errorSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    404: {
      description: 'Nie znaleziono użytkownika',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const unblockUserRoute = createRoute({
  method: 'delete',
  path: '/blocks/{userId}',
  tags: ['Safety'],
  summary: 'Odblokowanie użytkownika',
  middleware: [requireAuthMiddleware],
  request: {
    params: z.object({ userId: z.string().min(1) }),
  },
  responses: {
    200: {
      description: 'Użytkownik odblokowany',
      content: { 'application/json': { schema: okSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

export function createSafetyRouter() {
  const router = new OpenAPIHono<AppBindings>();

  router.openapi(createReportRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }
    const body = c.req.valid('json');
    const db = c.get('db');
    const id = crypto.randomUUID();
    await db.insert(reports).values({
      id,
      reporterId: user.id,
      targetType: body.targetType,
      targetId: body.targetId,
      reason: body.reason,
      details: body.details ?? '',
      createdAt: new Date().toISOString(),
    });
    return c.json({ id, ok: true }, 201);
  });

  router.openapi(listBlocksRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }
    const db = c.get('db');
    const rows = await db
      .select({
        userId: users.id,
        displayName: users.displayName,
        avatarUpdatedAt: users.avatarUpdatedAt,
        blockedAt: userBlocks.createdAt,
      })
      .from(userBlocks)
      .innerJoin(users, eq(userBlocks.blockedId, users.id))
      .where(eq(userBlocks.blockerId, user.id))
      .orderBy(desc(userBlocks.createdAt))
      .all();

    return c.json(
      {
        blocks: rows.map((r) => ({
          userId: r.userId,
          displayName: r.displayName,
          avatarUrl: buildAvatarUrl(r.userId, r.avatarUpdatedAt),
          blockedAt: r.blockedAt,
        })),
      },
      200,
    );
  });

  router.openapi(blockUserRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }
    const { userId } = c.req.valid('param');
    if (userId === user.id) {
      return c.json(
        { error: 'CANNOT_BLOCK_SELF', message: 'Nie możesz zablokować samego siebie.' },
        400,
      );
    }

    const db = c.get('db');
    const target = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).get();
    if (!target) {
      return c.json({ error: 'NOT_FOUND', message: 'Nie znaleziono użytkownika.' }, 404);
    }

    const existing = await db
      .select({ id: userBlocks.id })
      .from(userBlocks)
      .where(and(eq(userBlocks.blockerId, user.id), eq(userBlocks.blockedId, userId)))
      .get();

    if (!existing) {
      await db.insert(userBlocks).values({
        id: crypto.randomUUID(),
        blockerId: user.id,
        blockedId: userId,
        createdAt: new Date().toISOString(),
      });
    }

    return c.json({ ok: true }, 200);
  });

  router.openapi(unblockUserRoute, async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED', message: 'Wymagane logowanie.' }, 401);
    }
    const { userId } = c.req.valid('param');
    const db = c.get('db');
    await db
      .delete(userBlocks)
      .where(and(eq(userBlocks.blockerId, user.id), eq(userBlocks.blockedId, userId)));

    return c.json({ ok: true }, 200);
  });

  return router;
}
