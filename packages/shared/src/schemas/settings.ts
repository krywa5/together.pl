import { z } from 'zod';
import { meetingCategorySchema } from './meetings.js';

export const MIN_NOTIFICATION_RADIUS_KM = 0;
export const MAX_NOTIFICATION_RADIUS_KM = 100;
/**
 * When the slider is set to 0 km, we still match immediate neighbors up to 0.5 km (500 m)
 * so someone standing right next to the user (e.g. 1 meter away) receives notifications.
 */
export const ZERO_RADIUS_IMMEDIATE_KM = 0.5;

export const updateSettingsSchema = z
  .object({
    notificationsEnabled: z.boolean(),
    commentNotificationsEnabled: z.boolean().default(true),
    notificationRadiusKm: z
      .number()
      .int('Promień musi być liczbą całkowitą')
      .min(MIN_NOTIFICATION_RADIUS_KM, 'Minimalny promień to 0 km')
      .max(MAX_NOTIFICATION_RADIUS_KM, 'Maksymalny promień to 100 km'),
    homeLat: z.number().min(-90).max(90).nullable(),
    homeLng: z.number().min(-180).max(180).nullable(),
    homeLocationLabel: z.string().trim().max(120).nullable(),
    notificationCategories: z.array(meetingCategorySchema).default([]),
  })
  .refine(
    (data) =>
      (data.homeLat === null && data.homeLng === null) ||
      (data.homeLat !== null && data.homeLng !== null),
    {
      message: 'Współrzędne lokalizacji muszą zawierać szerokość i długość geograficzną',
      path: ['homeLat'],
    },
  );

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
