import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { desc } from 'drizzle-orm';
import { emailLogs } from '../db/schema.js';
import type { AppBindings } from '../types.js';

const emailLogSchema = z.object({
  id: z.string(),
  toEmail: z.string(),
  subject: z.string(),
  bodyText: z.string(),
  kind: z.enum([
    'NEARBY_MEETING',
    'PARTICIPANT_JOINED',
    'PARTICIPANT_LEFT',
    'MEETING_UPDATED',
    'MEETING_CANCELLED',
    'NEW_COMMENT',
    'MEETING_REMINDER',
    'WAITLIST_SPOT_OPEN',
    'CONTENT_REPORTED',
    'EMAIL_VERIFICATION',
    'PASSWORD_RESET',
  ]),
  status: z.enum(['LOGGED', 'SENT', 'FAILED']),
  error: z.string().nullable(),
  createdAt: z.string(),
});

const listDevEmailsRoute = createRoute({
  method: 'get',
  path: '/emails',
  tags: ['Dev'],
  summary: 'Podgląd ostatnich powiadomień e-mail w trybie deweloperskim',
  responses: {
    200: {
      description: 'Lista zapisanych logów e-mail',
      content: {
        'application/json': {
          schema: z.object({
            emails: z.array(emailLogSchema),
          }),
        },
      },
    },
    404: {
      description: 'Endpoint wyłączony poza trybem dev',
      content: {
        'application/json': {
          schema: z.object({ error: z.string(), message: z.string() }),
        },
      },
    },
  },
});

export function createDevRouter() {
  const router = new OpenAPIHono<AppBindings>();

  router.openapi(listDevEmailsRoute, async (c) => {
    if (c.env.EMAIL_PROVIDER && c.env.EMAIL_PROVIDER !== 'dev') {
      return c.json(
        { error: 'NOT_FOUND', message: 'Podgląd dev e-maili jest wyłączony.' },
        404,
      );
    }

    const db = c.get('db');
    const rows = await db
      .select()
      .from(emailLogs)
      .orderBy(desc(emailLogs.createdAt))
      .limit(50)
      .all();

    return c.json({ emails: rows }, 200);
  });

  return router;
}
