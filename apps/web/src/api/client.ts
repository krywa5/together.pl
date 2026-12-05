import type {
  AdminReportItem,
  AuthResponse,
  BlockedUserSummary,
  ChangePasswordInput,
  CreateChatMessageInput,
  CreateMeetingCommentInput,
  CreateMeetingInput,
  CreateReportInput,
  ForgotPasswordInput,
  LoginInput,
  MeetingCategory,
  MeetingChatMessage,
  MeetingComment,
  MeetingDecision,
  MeetingDetails,
  MeetingMode,
  MeetingSummary,
  PublicUserProfile,
  PushConfigResponse,
  PushSubscriptionInput,
  PushTestResponse,
  PushUnsubscribeInput,
  RegisterInput,
  ResetPasswordInput,
  UpdateArrivalStatusInput,
  UpdateMeetingInput,
  UpdateProfileInput,
  UpdateSettingsInput,
  UserProfile,
} from '@together/shared';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

/** Resolves API-relative URLs (e.g. avatar URLs returned by the API) against the API base URL. */
export const resolveApiUrl = (path: string | null | undefined): string | null => {
  if (!path) return null;
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  return `${API_BASE_URL}${path}`;
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const request = async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  const text = await response.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof data?.error === 'string' ? data.error : 'UNKNOWN_ERROR',
      typeof data?.message === 'string'
        ? data.message
        : `Błąd zapytania HTTP ${response.status}`,
    );
  }

  return data as T;
};

export interface ListMeetingsParams {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  mode?: MeetingMode;
  category?: MeetingCategory;
  q?: string;
  includeRejected?: boolean;
  includeArchived?: boolean;
  onlyArchived?: boolean;
  participating?: boolean;
  mine?: boolean;
}

export interface DevEmailLog {
  id: string;
  toEmail: string;
  subject: string;
  bodyText: string;
  kind: 'NEARBY_MEETING' | 'PARTICIPANT_JOINED';
  status: 'LOGGED' | 'SENT' | 'FAILED';
  error: string | null;
  createdAt: string;
}

export const apiClient = {
  register(input: RegisterInput): Promise<AuthResponse> {
    return request<AuthResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  login(input: LoginInput): Promise<AuthResponse> {
    return request<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getGoogleOAuthStatus(): Promise<{ enabled: boolean }> {
    return request<{ enabled: boolean }>('/api/v1/auth/google/status');
  },

  logout(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/v1/auth/logout', {
      method: 'POST',
    });
  },

  verifyEmail(token: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  resendVerification(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/v1/auth/resend-verification', {
      method: 'POST',
    });
  },

  forgotPassword(input: ForgotPasswordInput): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  resetPassword(input: ResetPasswordInput): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async getMe(): Promise<UserProfile | null> {
    try {
      return await request<UserProfile>('/api/v1/auth/me');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }
      throw error;
    }
  },

  updateSettings(input: UpdateSettingsInput): Promise<UserProfile> {
    return request<UserProfile>('/api/v1/users/me/settings', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  updateProfile(input: UpdateProfileInput): Promise<UserProfile> {
    return request<UserProfile>('/api/v1/users/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  changePassword(input: ChangePasswordInput): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/v1/users/me/password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  uploadAvatar(dataUrl: string): Promise<UserProfile> {
    return request<UserProfile>('/api/v1/users/me/avatar', {
      method: 'PUT',
      body: JSON.stringify({ dataUrl }),
    });
  },

  deleteAvatar(): Promise<UserProfile> {
    return request<UserProfile>('/api/v1/users/me/avatar', {
      method: 'DELETE',
    });
  },

  getPublicProfile(userId: string): Promise<PublicUserProfile> {
    return request<PublicUserProfile>(`/api/v1/users/${encodeURIComponent(userId)}/profile`);
  },

  createReport(input: CreateReportInput): Promise<{ id: string; ok: boolean }> {
    return request<{ id: string; ok: boolean }>('/api/v1/safety/reports', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  listAdminReports(): Promise<{ reports: AdminReportItem[] }> {
    return request<{ reports: AdminReportItem[] }>('/api/v1/safety/reports');
  },

  deleteAdminReport(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/v1/safety/reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  listBlockedUsers(): Promise<{ blocks: BlockedUserSummary[] }> {
    return request<{ blocks: BlockedUserSummary[] }>('/api/v1/safety/blocks');
  },

  blockUser(userId: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/v1/safety/blocks/${encodeURIComponent(userId)}`, {
      method: 'POST',
    });
  },

  unblockUser(userId: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/v1/safety/blocks/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
  },

  listMeetings(params: ListMeetingsParams = {}): Promise<{ meetings: MeetingSummary[] }> {
    const search = new URLSearchParams();
    if (params.lat !== undefined) search.set('lat', String(params.lat));
    if (params.lng !== undefined) search.set('lng', String(params.lng));
    if (params.radiusKm !== undefined) search.set('radiusKm', String(params.radiusKm));
    if (params.mode) search.set('mode', params.mode);
    if (params.category) search.set('category', params.category);
    if (params.q) search.set('q', params.q);
    if (params.includeRejected) search.set('includeRejected', 'true');
    if (params.includeArchived) search.set('includeArchived', 'true');
    if (params.onlyArchived) search.set('onlyArchived', 'true');
    if (params.participating) search.set('participating', 'true');
    if (params.mine) search.set('mine', 'true');
    const qs = search.toString();
    return request<{ meetings: MeetingSummary[] }>(
      `/api/v1/meetings${qs ? `?${qs}` : ''}`,
    );
  },

  getMeeting(id: string): Promise<MeetingDetails> {
    return request<MeetingDetails>(`/api/v1/meetings/${encodeURIComponent(id)}`);
  },

  createMeeting(input: CreateMeetingInput): Promise<MeetingDetails> {
    return request<MeetingDetails>('/api/v1/meetings', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateMeeting(id: string, input: UpdateMeetingInput): Promise<MeetingDetails> {
    return request<MeetingDetails>(`/api/v1/meetings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  respondToMeeting(id: string, decision: MeetingDecision): Promise<MeetingDetails> {
    return request<MeetingDetails>(`/api/v1/meetings/${encodeURIComponent(id)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
  },

  leaveMeeting(id: string): Promise<MeetingDetails> {
    return request<MeetingDetails>(`/api/v1/meetings/${encodeURIComponent(id)}/leave`, {
      method: 'POST',
    });
  },

  cancelMeeting(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/v1/meetings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  hardDeleteMeeting(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/v1/meetings/${encodeURIComponent(id)}/permanent`, {
      method: 'DELETE',
    });
  },

  createMeetingComment(
    meetingId: string,
    input: CreateMeetingCommentInput,
  ): Promise<MeetingComment> {
    return request<MeetingComment>(
      `/api/v1/meetings/${encodeURIComponent(meetingId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  endorseParticipant(meetingId: string, toUserId: string): Promise<MeetingDetails> {
    return request<MeetingDetails>(
      `/api/v1/meetings/${encodeURIComponent(meetingId)}/endorse`,
      {
        method: 'POST',
        body: JSON.stringify({ toUserId }),
      },
    );
  },

  listMeetingChat(meetingId: string): Promise<{ messages: MeetingChatMessage[] }> {
    return request<{ messages: MeetingChatMessage[] }>(
      `/api/v1/meetings/${encodeURIComponent(meetingId)}/chat`,
    );
  },

  sendMeetingChatMessage(
    meetingId: string,
    input: CreateChatMessageInput,
  ): Promise<MeetingChatMessage> {
    return request<MeetingChatMessage>(
      `/api/v1/meetings/${encodeURIComponent(meetingId)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  updateArrivalStatus(
    meetingId: string,
    input: UpdateArrivalStatusInput,
  ): Promise<MeetingDetails> {
    return request<MeetingDetails>(
      `/api/v1/meetings/${encodeURIComponent(meetingId)}/arrival-status`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
  },

  joinWaitlist(meetingId: string): Promise<MeetingDetails> {
    return request<MeetingDetails>(
      `/api/v1/meetings/${encodeURIComponent(meetingId)}/waitlist`,
      { method: 'POST' },
    );
  },

  leaveWaitlist(meetingId: string): Promise<MeetingDetails> {
    return request<MeetingDetails>(
      `/api/v1/meetings/${encodeURIComponent(meetingId)}/waitlist`,
      { method: 'DELETE' },
    );
  },

  getPushConfig(): Promise<PushConfigResponse> {
    return request<PushConfigResponse>('/api/v1/push/config');
  },

  subscribePush(
    input: PushSubscriptionInput,
  ): Promise<{ subscribed: boolean; subscriptionCount: number }> {
    return request<{ subscribed: boolean; subscriptionCount: number }>(
      '/api/v1/push/subscribe',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  unsubscribePush(
    input: PushUnsubscribeInput,
  ): Promise<{ unsubscribed: boolean; subscriptionCount: number }> {
    return request<{ unsubscribed: boolean; subscriptionCount: number }>(
      '/api/v1/push/unsubscribe',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  sendTestPush(): Promise<PushTestResponse> {
    return request<PushTestResponse>('/api/v1/push/test', {
      method: 'POST',
    });
  },

  listDevEmails(): Promise<{ emails: DevEmailLog[] }> {
    return request<{ emails: DevEmailLog[] }>('/api/v1/dev/emails');
  },
};
