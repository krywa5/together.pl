import { z } from 'zod';

export const reportTargetTypeSchema = z.enum(['MEETING', 'COMMENT', 'USER']);
export const reportReasonSchema = z.enum([
  'SPAM',
  'HARASSMENT',
  'INAPPROPRIATE',
  'FAKE',
  'OTHER',
]);

export type ReportTargetType = z.infer<typeof reportTargetTypeSchema>;
export type ReportReason = z.infer<typeof reportReasonSchema>;

export const REPORT_REASON_OPTIONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'SPAM', label: 'Spam lub reklama' },
  { value: 'HARASSMENT', label: 'Nękanie lub obraźliwe zachowanie' },
  { value: 'INAPPROPRIATE', label: 'Nieodpowiednia treść' },
  { value: 'FAKE', label: 'Fałszywe spotkanie lub podszywanie się' },
  { value: 'OTHER', label: 'Inny powód' },
];

export const createReportSchema = z.object({
  targetType: reportTargetTypeSchema,
  targetId: z.string().min(1),
  reason: reportReasonSchema,
  details: z.string().trim().max(500, 'Opis może mieć maksymalnie 500 znaków').default(''),
});

export const blockedUserSummarySchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  blockedAt: z.string(),
});

export const adminReportItemSchema = z.object({
  id: z.string(),
  reporterId: z.string(),
  reporterName: z.string(),
  reporterEmail: z.string(),
  targetType: reportTargetTypeSchema,
  targetId: z.string(),
  targetSummary: z.string().nullable(),
  targetMeetingId: z.string().nullable(),
  reason: reportReasonSchema,
  details: z.string(),
  createdAt: z.string(),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;
export type BlockedUserSummary = z.infer<typeof blockedUserSummarySchema>;
export type AdminReportItem = z.infer<typeof adminReportItemSchema>;
