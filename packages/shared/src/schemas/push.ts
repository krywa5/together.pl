import { z } from 'zod';

export const pushSubscriptionInputSchema = z.object({
  endpoint: z.string().trim().url().max(2048),
  p256dh: z.string().trim().min(16).max(512),
  auth: z.string().trim().min(8).max(256),
});

export const pushUnsubscribeInputSchema = z.object({
  endpoint: z.string().trim().url().max(2048),
});

export const pushConfigResponseSchema = z.object({
  enabled: z.boolean(),
  publicKey: z.string().nullable(),
  subscriptionCount: z.number().int().nonnegative(),
});

export const pushTestResponseSchema = z.object({
  attempted: z.number().int().nonnegative(),
  delivered: z.number().int().nonnegative(),
  removed: z.number().int().nonnegative(),
  errors: z.array(z.string()).optional(),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionInputSchema>;
export type PushUnsubscribeInput = z.infer<typeof pushUnsubscribeInputSchema>;
export type PushConfigResponse = z.infer<typeof pushConfigResponseSchema>;
export type PushTestResponse = z.infer<typeof pushTestResponseSchema>;
