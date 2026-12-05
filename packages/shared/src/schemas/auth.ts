import { z } from 'zod';
import { meetingCategorySchema } from './meetings.js';
import {
  displayNameModeSchema,
  firstNameSchema,
  lastNameSchema,
  optionalNicknameSchema,
  validateNicknameModeDependency,
} from './profile.js';

export const registerSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Podaj poprawny adres e-mail'),
    password: z
      .string()
      .min(8, 'Hasło musi mieć co najmniej 8 znaków')
      .max(128, 'Hasło jest zbyt długie'),
    firstName: firstNameSchema,
    lastName: lastNameSchema,
    nickname: optionalNicknameSchema,
    displayNameMode: displayNameModeSchema.default('FULL_NAME'),
  })
  .superRefine(validateNicknameModeDependency);

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Podaj poprawny adres e-mail'),
  password: z.string().min(1, 'Podaj hasło'),
});

export const userProfileSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  firstName: z.string(),
  lastName: z.string(),
  nickname: z.string().nullable(),
  displayNameMode: displayNameModeSchema,
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  notificationsEnabled: z.boolean(),
  notificationRadiusKm: z.number().int().min(0).max(100),
  notificationCategories: z.array(meetingCategorySchema),
  homeLat: z.number().nullable(),
  homeLng: z.number().nullable(),
  homeLocationLabel: z.string().nullable(),
  createdAt: z.string(),
});

export const authResponseSchema = z.object({
  user: userProfileSchema,
  token: z.string(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UserProfile = z.infer<typeof userProfileSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
