import type {
  ActivityData,
  AdminDashboardData,
  AdminMappingData,
  AdminParticipant,
  AdminSessionData,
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
  adminLogin: (username: string, password: string) =>
    request<AdminSessionData>('/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminLogout: () =>
    request<{ logged_out: boolean }>('/admin/auth/logout', { method: 'POST' }),
  adminMe: () => request<AdminSessionData>('/admin/auth/me'),
  adminDashboard: () => request<AdminDashboardData>('/admin/dashboard'),
  adminMasterData: () =>
    request<{
      levels: Array<{
        level: number;
        name: string;
        required_total_xp: number;
      }>;
      configurations: Array<{
        key: string;
        value: string;
        data_type: string;
        version: number;
        description: string | null;
      }>;
      attendance_rewards: Array<{
        id: string;
        event_name: string | null;
        reward_type: string;
        milestone: number;
        xp_delta: number;
      }>;
    }>('/admin/master-data'),
  adminParticipants: (query = '', status = '') =>
    request<{ items: AdminParticipant[]; count: number }>(
      `/admin/participants?q=${encodeURIComponent(query)}&status=${encodeURIComponent(status)}`,
    ),
  adminCreateParticipant: (payload: {
    nik: string;
    nickname: string;
    pin: string;
  }) =>
    request<{ participant: AdminParticipant }>('/admin/participants', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminGuilds: () =>
    request<{
      items: Array<{
        id: string;
        name: string;
        display_name: string | null;
        status: string;
      }>;
    }>('/admin/guilds'),
  adminCreateGuild: (payload: {
    name: string;
    display_name?: string;
    division_name?: string;
  }) =>
    request<{ id: string; name: string; division_id: string }>(
      '/admin/guilds',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminUpdateParticipant: (
    id: string,
    payload: { nickname?: string; status?: string; guild_id?: string },
  ) =>
    request<{ participant: AdminParticipant }>(
      `/admin/participants/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminPreviewImport: (filename: string, content: string) =>
    request<{
      valid_rows: Array<Record<string, string>>;
      valid_count: number;
      errors: Array<Record<string, unknown>>;
      error_count: number;
    }>('/admin/participants/import/preview', {
      method: 'POST',
      body: JSON.stringify({ filename, content }),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminCommitImport: (filename: string, content: string) =>
    request<{ created_count: number; errors: Array<Record<string, unknown>> }>(
      '/admin/participants/import/commit',
      {
        method: 'POST',
        body: JSON.stringify({ filename, content }),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminMappings: () =>
    request<{ items: AdminMappingData[] }>('/admin/strava/mappings'),
  adminMapAthlete: (payload: {
    athlete_id: string;
    participant_id: string;
    idempotency_key: string;
    confirmed: boolean;
  }) =>
    request<{ status: string; mapping_id?: string }>('/admin/strava/mappings', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminActivities: () =>
    request<{ items: ActivityData[] }>('/admin/activities'),
  adminQuests: () =>
    request<{
      items: Array<{
        id: string;
        name: string;
        quest_type: string;
        target_value: number;
        unit: string;
        reward_xp: number;
        period_type: string;
        starts_at: string | null;
        ends_at: string | null;
        active: boolean;
      }>;
    }>('/admin/quests'),
  adminCreateQuest: (payload: {
    name: string;
    quest_type: string;
    target_value: number;
    unit: string;
    reward_xp: number;
    period_type: string;
    starts_at?: string;
    ends_at?: string;
  }) =>
    request<{ id: string }>('/admin/quests', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminEvents: () =>
    request<{
      items: Array<{
        id: string;
        name: string;
        starts_at: string;
        ends_at: string;
        status: string;
        count_for_streak: boolean;
      }>;
    }>('/admin/events'),
  adminCreateEvent: (payload: {
    name: string;
    starts_at: string;
    ends_at: string;
    count_for_streak: boolean;
  }) =>
    request<{ id: string; qr_token: string }>('/admin/events', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminAudit: () =>
    request<{
      items: Array<{
        id: string;
        action: string;
        entity_type: string;
        result: string;
        occurred_at: string;
      }>;
    }>('/admin/audit'),
};
