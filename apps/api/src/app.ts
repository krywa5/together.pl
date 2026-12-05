import { OpenAPIHono } from '@hono/zod-openapi';
import { swaggerUI } from '@hono/swagger-ui';
import { cors } from 'hono/cors';
import { createDb } from './db/index.js';
import { attachUserMiddleware } from './lib/jwt.js';
import { createEmailService, type EmailService } from './services/email.js';
import { createPushService, type PushService } from './services/webPush.js';
import { createAuthRouter } from './routes/auth.js';
import { createSettingsRouter } from './routes/settings.js';
import { createProfileRouter } from './routes/profile.js';
import { createMeetingsRouter } from './routes/meetings.js';
import { createSafetyRouter } from './routes/safety.js';
import { createPushRouter } from './routes/push.js';
import { createDevRouter } from './routes/dev.js';
import type { AppBindings } from './types.js';

export interface CreateAppOptions {
  emailService?: EmailService;
  pushService?: PushService;
  awaitNotifications?: boolean;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new OpenAPIHono<AppBindings>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            error: 'VALIDATION_ERROR',
            message: 'Przesłane dane są nieprawidłowe.',
            issues: result.error.issues,
          },
          400,
        );
      }
    },
  });

  app.use(
    '/api/*',
    cors({
      origin: (origin, c) => {
        const requestOrigin = new URL(c.req.url).origin;
        const allowed = c.env.APP_URL || requestOrigin;
        if (!origin) return allowed;
        if (
          origin === requestOrigin ||
          origin === allowed ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:')
        ) {
          return origin;
        }
        return allowed;
      },
      credentials: true,
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use('/api/*', async (c, next) => {
    const db = createDb(c.env.DB);
    c.set('db', db);
    c.set('emailService', options.emailService ?? createEmailService(c.env, db, c.req.url));
    c.set('pushService', options.pushService ?? createPushService(c.env, db));
    await next();
  });

  app.use('/api/*', attachUserMiddleware);

  app.get('/api/v1/health', (c) =>
    c.json({ status: 'ok', service: 'together.pl-api' }),
  );

  app.route('/api/v1/auth', createAuthRouter({ awaitNotifications: options.awaitNotifications }));
  app.route('/api/v1/users', createSettingsRouter());
  app.route('/api/v1/users', createProfileRouter());
  app.route(
    '/api/v1/meetings',
    createMeetingsRouter({ awaitNotifications: options.awaitNotifications }),
  );
  app.route(
    '/api/v1/safety',
    createSafetyRouter({ awaitNotifications: options.awaitNotifications }),
  );
  app.route('/api/v1/push', createPushRouter());
  app.route('/api/v1/dev', createDevRouter());

  app.doc('/api/v1/doc', {
    openapi: '3.1.0',
    info: {
      title: 'together.pl API',
      version: '0.1.0',
      description:
        'API-first backend dla aplikacji together.pl (desktop web + przyszła aplikacja mobilna).',
    },
  });

  app.get('/api/v1/ui', swaggerUI({ url: '/api/v1/doc' }));

  app.onError((err, c) => {
    console.error('[together.pl API error]', err);
    return c.json(
      {
        error: 'INTERNAL_SERVER_ERROR',
        message: 'Wystąpił nieoczekiwany błąd serwera.',
      },
      500,
    );
  });

  return app;
}
