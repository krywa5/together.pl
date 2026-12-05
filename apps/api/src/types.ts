import type { UserProfile } from '@together/shared';
import type { AppDb } from './db/index.js';
import type { EmailService } from './services/email.js';
import type { PushService } from './services/webPush.js';

export interface Env {
  DB: D1Database;
  JWT_SECRET: string;
  APP_URL?: string;
  EMAIL_PROVIDER?: 'dev' | 'gmail-smtp';
  GMAIL_USER?: string;
  GMAIL_APP_PASS?: string;
  GMAIL_FROM_NAME?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
}

export interface AppVariables {
  db: AppDb;
  emailService: EmailService;
  pushService: PushService;
  user: UserProfile | null;
}

export interface AppBindings {
  Bindings: Env;
  Variables: AppVariables;
}
