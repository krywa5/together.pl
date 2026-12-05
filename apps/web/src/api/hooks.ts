import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ChangePasswordInput,
  CreateChatMessageInput,
  CreateMeetingCommentInput,
  CreateMeetingInput,
  CreateReportInput,
  ForgotPasswordInput,
  LoginInput,
  MeetingDecision,
  RegisterInput,
  ResetPasswordInput,
  UpdateArrivalStatusInput,
  UpdateMeetingInput,
  UpdateProfileInput,
  UpdateSettingsInput,
  UserProfile,
} from '@together/shared';
import { apiClient, type ListMeetingsParams } from './client';

export const queryKeys = {
  me: ['auth', 'me'] as const,
  googleOAuthStatus: ['auth', 'google', 'status'] as const,
  blocks: ['safety', 'blocks'] as const,
  adminReports: ['safety', 'admin', 'reports'] as const,
  publicProfile: (userId: string) => ['users', 'profile', userId] as const,
  meetings: (params: ListMeetingsParams) => ['meetings', 'list', params] as const,
  meeting: (id: string) => ['meetings', 'detail', id] as const,
  meetingChat: (id: string) => ['meetings', 'chat', id] as const,
};

export function useCurrentUser() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => apiClient.getMe(),
    staleTime: 60_000,
    retry: false,
  });
}

export function useGoogleOAuthStatus() {
  return useQuery({
    queryKey: queryKeys.googleOAuthStatus,
    queryFn: () => apiClient.getGoogleOAuthStatus(),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => apiClient.register(input),
    onSuccess: (data) => {
      qc.setQueryData(queryKeys.me, data.user);
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => apiClient.login(input),
    onSuccess: (data) => {
      qc.setQueryData(queryKeys.me, data.user);
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.logout(),
    onSuccess: () => {
      qc.setQueryData(queryKeys.me, null);
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useVerifyEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => apiClient.verifyEmail(token),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useResendVerification() {
  return useMutation({
    mutationFn: () => apiClient.resendVerification(),
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (input: ForgotPasswordInput) => apiClient.forgotPassword(input),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (input: ResetPasswordInput) => apiClient.resetPassword(input),
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateSettingsInput) => apiClient.updateSettings(input),
    onSuccess: (user) => {
      qc.setQueryData(queryKeys.me, user);
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

function useProfileMutation<TInput>(mutationFn: (input: TInput) => Promise<UserProfile>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (user) => {
      qc.setQueryData(queryKeys.me, user);
      // Names and avatars are visible on meetings, participants and comments
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useUpdateProfile() {
  return useProfileMutation((input: UpdateProfileInput) => apiClient.updateProfile(input));
}

export function useUploadAvatar() {
  return useProfileMutation((dataUrl: string) => apiClient.uploadAvatar(dataUrl));
}

export function useDeleteAvatar() {
  return useProfileMutation((_: void) => apiClient.deleteAvatar());
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: ChangePasswordInput) => apiClient.changePassword(input),
  });
}

export function usePublicProfile(userId: string) {
  return useQuery({
    queryKey: queryKeys.publicProfile(userId),
    queryFn: () => apiClient.getPublicProfile(userId),
    enabled: Boolean(userId),
  });
}

export function useCreateReport() {
  return useMutation({
    mutationFn: (input: CreateReportInput) => apiClient.createReport(input),
  });
}

export function useAdminReports(enabled = true) {
  return useQuery({
    queryKey: queryKeys.adminReports,
    queryFn: () => apiClient.listAdminReports(),
    enabled,
  });
}

export function useDeleteAdminReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.deleteAdminReport(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.adminReports });
    },
  });
}

export function useBlockedUsers(enabled = true) {
  return useQuery({
    queryKey: queryKeys.blocks,
    queryFn: () => apiClient.listBlockedUsers(),
    enabled,
  });
}

export function useBlockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => apiClient.blockUser(userId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.blocks });
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useUnblockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => apiClient.unblockUser(userId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.blocks });
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useMeetings(params: ListMeetingsParams) {
  return useQuery({
    queryKey: queryKeys.meetings(params),
    queryFn: () => apiClient.listMeetings(params),
  });
}

export function useMeetingDetails(id: string) {
  return useQuery({
    queryKey: queryKeys.meeting(id),
    queryFn: () => apiClient.getMeeting(id),
    enabled: Boolean(id),
  });
}

export function useCreateMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMeetingInput) => apiClient.createMeeting(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useUpdateMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateMeetingInput }) =>
      apiClient.updateMeeting(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.meeting(updated.id), updated);
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useRespondToMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: MeetingDecision }) =>
      apiClient.respondToMeeting(id, decision),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.meeting(updated.id), updated);
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useLeaveMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.leaveMeeting(id),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.meeting(updated.id), updated);
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useCancelMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.cancelMeeting(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useHardDeleteMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.hardDeleteMeeting(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['meetings'] });
    },
  });
}

export function useCreateMeetingComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      meetingId,
      input,
    }: {
      meetingId: string;
      input: CreateMeetingCommentInput;
    }) => apiClient.createMeetingComment(meetingId, input),
    onSuccess: (_comment, variables) => {
      void qc.invalidateQueries({ queryKey: queryKeys.meeting(variables.meetingId) });
    },
  });
}

export function useEndorseParticipant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ meetingId, toUserId }: { meetingId: string; toUserId: string }) =>
      apiClient.endorseParticipant(meetingId, toUserId),
    onSuccess: (updated, variables) => {
      qc.setQueryData(queryKeys.meeting(updated.id), updated);
      void qc.invalidateQueries({ queryKey: queryKeys.publicProfile(variables.toUserId) });
    },
  });
}

export function useMeetingChat(meetingId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.meetingChat(meetingId),
    queryFn: () => apiClient.listMeetingChat(meetingId),
    enabled: Boolean(meetingId) && enabled,
    refetchInterval: 10_000,
  });
}

export function useSendMeetingChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      meetingId,
      input,
    }: {
      meetingId: string;
      input: CreateChatMessageInput;
    }) => apiClient.sendMeetingChatMessage(meetingId, input),
    onSuccess: (_msg, variables) => {
      void qc.invalidateQueries({ queryKey: queryKeys.meetingChat(variables.meetingId) });
    },
  });
}

export function useUpdateArrivalStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      meetingId,
      input,
    }: {
      meetingId: string;
      input: UpdateArrivalStatusInput;
    }) => apiClient.updateArrivalStatus(meetingId, input),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.meeting(updated.id), updated);
    },
  });
}

export function useJoinWaitlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (meetingId: string) => apiClient.joinWaitlist(meetingId),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.meeting(updated.id), updated);
    },
  });
}

export function useLeaveWaitlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (meetingId: string) => apiClient.leaveWaitlist(meetingId),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.meeting(updated.id), updated);
    },
  });
}
