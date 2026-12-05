import { z } from 'zod';

export const AVATAR_SIZE_PX = 256;
/** Max length of the base64 data URL accepted by the API (~300 KB of text ≈ 220 KB image). */
export const AVATAR_MAX_DATA_URL_LENGTH = 300_000;
/** Max size of the original file selected by the user (before client-side resizing). */
export const AVATAR_MAX_SOURCE_FILE_BYTES = 10 * 1024 * 1024;
export const AVATAR_ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export const displayNameModeSchema = z.enum([
  'FIRST_NAME',
  'FULL_NAME',
  'NICKNAME',
  'FIRST_NAME_AND_NICKNAME',
]);

export type DisplayNameMode = z.infer<typeof displayNameModeSchema>;

export const firstNameSchema = z
  .string()
  .trim()
  .min(2, 'Imię musi mieć co najmniej 2 znaki')
  .max(40, 'Imię może mieć maksymalnie 40 znaków');

export const lastNameSchema = z
  .string()
  .trim()
  .min(2, 'Nazwisko musi mieć co najmniej 2 znaki')
  .max(40, 'Nazwisko może mieć maksymalnie 40 znaków');

export const optionalNicknameSchema = z
  .string()
  .trim()
  .max(40, 'Pseudonim może mieć maksymalnie 40 znaków')
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional()
  .refine((val) => val === null || val === undefined || val.length >= 2, {
    message: 'Pseudonim musi mieć co najmniej 2 znaki',
  });

/**
 * Formats the public display name based on the user's selected mode.
 * Example for FIRST_NAME_AND_NICKNAME: "Krystian (Krisu)".
 */
export function formatUserDisplayName(params: {
  firstName: string;
  lastName: string;
  nickname?: string | null;
  displayNameMode: DisplayNameMode;
}): string {
  const first = params.firstName.trim();
  const last = params.lastName.trim();
  const nick = params.nickname?.trim() || null;

  switch (params.displayNameMode) {
    case 'FIRST_NAME':
      return first;
    case 'FULL_NAME':
      return last ? `${first} ${last}` : first;
    case 'NICKNAME':
      return nick ?? first;
    case 'FIRST_NAME_AND_NICKNAME':
      return nick ? `${first} (${nick})` : first;
  }
}

export function validateNicknameModeDependency(
  data: { nickname?: string | null; displayNameMode: DisplayNameMode },
  ctx: z.RefinementCtx,
): void {
  const hasNickname = Boolean(data.nickname && data.nickname.trim().length > 0);
  if (
    !hasNickname &&
    (data.displayNameMode === 'NICKNAME' ||
      data.displayNameMode === 'FIRST_NAME_AND_NICKNAME')
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Aby wybrać tę opcję, musisz podać pseudonim',
      path: ['displayNameMode'],
    });
  }
}

export const updateProfileSchema = z
  .object({
    firstName: firstNameSchema,
    lastName: lastNameSchema,
    nickname: optionalNicknameSchema,
    displayNameMode: displayNameModeSchema,
    bio: z
      .string()
      .trim()
      .max(300, 'Opis „O mnie” może mieć maksymalnie 300 znaków')
      .default(''),
    interests: z
      .array(z.string().trim().min(1).max(30))
      .max(10, 'Możesz wybrać maksymalnie 10 zainteresowań')
      .default([]),
    age: z
      .number()
      .int('Wiek musi być liczbą całkowitą')
      .min(13, 'Minimalny wiek to 13 lat')
      .max(120, 'Nieprawidłowy wiek')
      .nullable()
      .optional(),
  })
  .superRefine(validateNicknameModeDependency);

export const publicUserProfileSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  role: z.enum(['USER', 'ADMIN']),
  avatarUrl: z.string().nullable(),
  bio: z.string(),
  interests: z.array(z.string()),
  age: z.number().int().nullable(),
  emailVerified: z.boolean(),
  hostedCount: z.number().int(),
  attendedCount: z.number().int(),
  endorsementsCount: z.number().int(),
  badges: z.array(z.string()),
  createdAt: z.string(),
});

export type PublicUserProfile = z.infer<typeof publicUserProfileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Podaj obecne hasło'),
    newPassword: z
      .string()
      .min(8, 'Nowe hasło musi mieć co najmniej 8 znaków')
      .max(128, 'Hasło jest zbyt długie'),
    confirmPassword: z.string().min(1, 'Powtórz nowe hasło'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Hasła nie są identyczne',
    path: ['confirmPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'Nowe hasło musi różnić się od obecnego',
    path: ['newPassword'],
  });

export const uploadAvatarSchema = z.object({
  dataUrl: z
    .string()
    .max(AVATAR_MAX_DATA_URL_LENGTH, 'Plik awatara jest zbyt duży')
    .regex(
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/,
      'Dozwolone formaty awatara: PNG, JPEG lub WebP',
    ),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type UploadAvatarInput = z.infer<typeof uploadAvatarSchema>;
