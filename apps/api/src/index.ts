import { createApp } from './app.js';
import { createDb } from './db/index.js';
import { createEmailService } from './services/email.js';
import { createPushService } from './services/webPush.js';
import { sendUpcomingMeetingReminders } from './services/meetingNotifications.js';
import type { Env } from './types.js';

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    const db = createDb(env.DB);
    const emailService = createEmailService(env, db);
    const pushService = createPushService(env, db);
    const appUrl = env.APP_URL || 'https://together-pl.krywa5.workers.dev';
    ctx.waitUntil(
      sendUpcomingMeetingReminders({
        db,
        emailService,
        pushService,
        appUrl,
      }),
    );
  },
};
