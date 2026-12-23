import type {
  ActivityData,
  ApiResponse,
  GuildData,
  HealthData,
  LeaderboardData,
  ParticipantData,
  ParticipantStats,
  QuestData,
  ReadinessData,
  VersionData,
} from './types';
import { ApiError } from './types';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<ApiResponse<T>> {
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
      ...init,
      headers: { Accept: 'application/json', ...init.headers },
    });
  } catch {
    throw new ApiError(
      'Backend is unavailable. Check that the API is running.',
      0,
    );
  } finally {
    clearTimeout(timeout);
  }

  const body = (await response.json().catch(() => null)) as
    | ApiResponse<T>
    | { error?: { message?: string } }
    | null;
  if (!response.ok) {
    throw new ApiError(
      body && 'error' in body && body.error?.message
        ? body.error.message
        : 'Request failed.',
      response.status,
    );
  }
  return body as ApiResponse<T>;
}

export const api = {
  health: () => request<HealthData>('/health'),
  readiness: () => request<ReadinessData>('/ready'),
  version: () => request<VersionData>('/version'),
  login: (nik: string, pin: string) =>
    request<{
      participant: ParticipantData;
      requires_nickname_activation: boolean;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ nik, pin }),
      headers: { 'Content-Type': 'application/json' },
    }),
  logout: () =>
    request<{ logged_out: boolean }>('/auth/logout', { method: 'POST' }),
  me: () =>
    request<{ participant: ParticipantData; stats: ParticipantStats }>(
      '/auth/me',
    ),
  updateProfile: (nickname: string) =>
    request<{ participant: ParticipantData }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ nickname }),
      headers: { 'Content-Type': 'application/json' },
    }),
  quests: () => request<{ quests: QuestData[] }>('/quests'),
  claimQuest: (questId: string) =>
    request<{ status: string; xp_awarded: number }>(
      `/quests/${questId}/claim`,
      { method: 'POST' },
    ),
  activities: (limit = 20) =>
    request<{ activities: ActivityData[]; total: number }>(
      `/activities?limit=${limit}`,
    ),
  submitActivity: (payload: {
    activity_id: string;
    idempotency_key: string;
    source_system: string;
    started_at: string;
    ended_at: string;
    duration_seconds: number;
    distance_km: number;
  }) =>
    request<{ status: string; xp_awarded: number }>('/activities', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  guild: () => request<GuildData>('/guild'),
  leaderboard: (scope = 'GLOBAL', metric = 'TOTAL_XP') =>
    request<LeaderboardData>(`/leaderboard?scope=${scope}&metric=${metric}`),
  attendance: (qrToken: string) =>
    request<{ status: string; xp_awarded?: number }>('/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ qr_token: qrToken }),
      headers: { 'Content-Type': 'application/json' },
    }),
};
