import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { and, desc, eq } from 'drizzle-orm';
import {
  adminReportItemSchema,
  blockedUserSummarySchema,
  createReportSchema,
} from '@together/shared';
import { meetingComments, meetings, reports, userBlocks, users } from '../db/schema.js';
import { buildAvatarUrl } from '../lib/avatar.js';
import { ADMIN_EMAIL, requireAdminMiddleware, requireAuthMiddleware } from '../lib/jwt.js';
import { buildContentReportedEmail } from '../services/email.js';
import type { AppBindings } from '../types.js';

const errorSchema = z.object({ error: z.string(), message: z.string() });
const okSchema = z.object({ ok: z.boolean() });

const createReportRoute = createRoute({
  method: 'post',
  path: '/reports',
  tags: ['Safety'],
  summary: 'Zgłoszenie spotkania, komentarza lub użytkownika (wysyła alert do administratora)',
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

const listReportsAdminRoute = createRoute({
  method: 'get',
  path: '/reports',
  tags: ['Safety', 'Admin'],
  summary: 'Lista wszystkich zgłoszeń naruszeń (wyłącznie dla administratora)',
  middleware: [requireAdminMiddleware],
  responses: {
    200: {
      description: 'Lista zgłoszeń',
      content: {
        'application/json': {
          schema: z.object({ reports: z.array(adminReportItemSchema) }),
        },
      },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    403: {
      description: 'Brak uprawnień administratora',
      content: { 'application/json': { schema: errorSchema } },
    },
  },
});

const deleteReportAdminRoute = createRoute({
  method: 'delete',
  path: '/reports/{id}',
  tags: ['Safety', 'Admin'],
  summary: 'Zamknięcie i usunięcie zgłoszenia z kolejki moderacji (wyłącznie dla administratora)',
  middleware: [requireAdminMiddleware],
  request: {
    params: z.object({ id: z.string().min(1) }),
  },
  responses: {
    200: {
      description: 'Zgłoszenie zostało usunięte',
      content: { 'application/json': { schema: okSchema } },
    },
    401: {
      description: 'Wymagane logowanie',
      content: { 'application/json': { schema: errorSchema } },
    },
    403: {
      description: 'Brak uprawnień administratora',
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

export interface SafetyRouterOptions {
  awaitNotifications?: boolean;
}

async function resolveReportTarget(
  db: AppBindings['Variables']['db'],
  targetType: 'MEETING' | 'COMMENT' | 'USER',
  targetId: string,
): Promise<{ targetSummary: string | null; targetMeetingId: string | null }> {
  if (targetType === 'MEETING') {
    const m = await db
      .select({ title: meetings.title })
      .from(meetings)
      .where(eq(meetings.id, targetId))
      .get();
    return {
      targetSummary: m ? m.title : null,
      targetMeetingId: m ? targetId : null,
    };
  }
  if (targetType === 'COMMENT') {
    const cm = await db
      .select({ content: meetingComments.content, meetingId: meetingComments.meetingId })
      .from(meetingComments)
      .where(eq(meetingComments.id, targetId))
      .get();
    return {
      targetSummary: cm
        ? cm.content.length > 100
          ? `${cm.content.slice(0, 100)}…`
          : cm.content
        : null,
      targetMeetingId: cm ? cm.meetingId : null,
    };
  }
  const u = await db
    .select({ displayName: users.displayName, email: users.email })
    .from(users)
    .where(eq(users.id, targetId))
    .get();
  return {
    targetSummary: u ? `${u.displayName} (${u.email})` : null,
    targetMeetingId: null,
  };
}

export function createSafetyRouter(options: SafetyRouterOptions = {}) {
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

    const appUrl = c.env.APP_URL || new URL(c.req.url).origin;
    const emailService = c.get('emailService');
    const notifyAdminTask = (async () => {
      const { targetSummary } = await resolveReportTarget(db, body.targetType, body.targetId);
      const adminUsers = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.role, 'ADMIN'))
        .all();

      const adminEmails = new Set<string>([ADMIN_EMAIL]);
      for (const admin of adminUsers) {
        if (admin.email) adminEmails.add(admin.email.trim().toLowerCase());
      }

      for (const adminEmail of adminEmails) {
        await emailService.send(
          buildContentReportedEmail({
            adminEmail,
            reporterName: user.displayName,
            reporterEmail: user.email,
            targetType: body.targetType,
            targetId: body.targetId,
            targetSummary,
            reason: body.reason,
            details: body.details ?? '',
            appUrl,
          }),
        );
      }
    })();

    if (options.awaitNotifications) {
      await notifyAdminTask;
    } else {
      try {
        c.executionCtx.waitUntil(notifyAdminTask);
      } catch {
        await notifyAdminTask;
      }
    }

    return c.json({ id, ok: true }, 201);
  });

  router.openapi(listReportsAdminRoute, async (c) => {
    const db = c.get('db');
    const rows = await db
      .select({
        report: reports,
        reporterName: users.displayName,
        reporterEmail: users.email,
      })
      .from(reports)
      .innerJoin(users, eq(reports.reporterId, users.id))
      .orderBy(desc(reports.createdAt))
      .all();

    const items = await Promise.all(
      rows.map(async (r) => {
        const { targetSummary, targetMeetingId } = await resolveReportTarget(
          db,
          r.report.targetType,
          r.report.targetId,
        );
        return {
          id: r.report.id,
          reporterId: r.report.reporterId,
          reporterName: r.reporterName,
          reporterEmail: r.reporterEmail,
          targetType: r.report.targetType,
          targetId: r.report.targetId,
          targetSummary,
          targetMeetingId,
          reason: r.report.reason,
          details: r.report.details,
          createdAt: r.report.createdAt,
        };
      }),
    );

    return c.json({ reports: items }, 200);
  });

  router.openapi(deleteReportAdminRoute, async (c) => {
    const { id } = c.req.valid('param');
    const db = c.get('db');
    await db.delete(reports).where(eq(reports.id, id));
    return c.json({ ok: true }, 200);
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
