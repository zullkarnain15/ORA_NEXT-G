import type {
  ActivityData,
  AdminAura,
  AuraSelection,
  AdminCharacterConfig,
  AdminDashboardData,
  AdminGameplaySettings,
  AdminMappingData,
  AdminParticipant,
  AdminSessionData,
  ApiResponse,
  CharacterState,
  GuildData,
  HealthData,
  LeaderboardData,
  ParticipantData,
  ParticipantStats,
  SeasonSnapshot,
  QuestData,
  ReadinessData,
  RunFeatureFlags,
  NicknameRules,
  AdminTitle,
  TitleData,
  TitleState,
  VersionData,
} from './types';
import { ApiError } from './types';

export type StravaAccountResponse = {
  account: {
    target_google_email?: string | null;
    auto_recovery_enabled?: boolean;
    max_recovery_attempts?: number;
    bound_strava_athlete_id?: string | null;
    bound_strava_account_name?: string | null;
    identity_verification_status?: string | null;
    trusted_strava_account_status?: string | null;
    google_identity_status?: string | null;
    last_successful_authentication?: string | null;
    config_version?: number;
  };
  session: Record<string, unknown>;
};

export type StravaAccountPayload =
  | StravaAccountResponse
  | Record<string, unknown>;

export type AdminSeasonRankingEntry = {
  rank: number;
  participant_id?: string;
  nickname?: string;
  nik?: string;
  guild_id?: string | null;
  guild?: string | null;
  name?: string;
  member_count?: number;
  season_xp: number;
  season_distance_km: number;
  season_activity_count: number;
  current_level?: number;
};

export type AdminSeasonSummary = SeasonSnapshot & {
  total_participants: number;
  total_distance_km: number;
  total_xp: number;
  individual_ranking?: AdminSeasonRankingEntry[];
  guild_ranking?: AdminSeasonRankingEntry[];
  archived_at?: string | null;
  archived_by?: string | null;
};

export type AdminSeasonManagement = {
  current: AdminSeasonSummary | null;
  drafts: SeasonSnapshot[];
  history: AdminSeasonSummary[];
};

export type StravaRecoveryHistoryResponse = {
  items: Array<{
    changed_at?: string;
    trigger?: string;
    attempt_number?: number;
    previous_session_status?: string;
    resulting_session_status?: string;
    result?: string;
    sanitized_error?: string | null;
    duration_seconds?: number;
  }>;
  offset?: number;
  limit?: number;
};

export type StravaVerificationStatus = {
  status: 'NOT_CONNECTED' | 'PENDING' | 'VERIFIED' | 'REJECTED' | 'REVOKED' | string;
  athlete_id: string | null;
  athlete_name: string | null;
  activity_id: string | null;
  source_url: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
};

export type ActivityImportExtractionReport = {
  status: 'READY' | 'INCOMPLETE' | string;
  extracted: boolean;
  missing_required_fields: string[];
  missing_optional_fields: string[];
  activity_id: string | null;
  athlete_id: string | null;
  athlete_name: string | null;
  activity_title: string | null;
  activity_type: string | null;
  start_date_utc: string | null;
  activity_date: string | null;
  distance_km: number | string | null;
  duration_seconds: number | string | null;
  elapsed_time_seconds: number | string | null;
  pace_seconds_per_km: number | string | null;
  elevation_gain_meters: number | string | null;
  source_url: string | null;
  submitted_url: string;
};

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<ApiResponse<T>> {
  const tracked = path.startsWith('/admin/') && (init.method ?? 'GET').toUpperCase() !== 'GET';
  if (tracked) window.dispatchEvent(new window.CustomEvent('ora-admin-request', { detail: 1 }));
  try {
    return await performRequest<T>(path, init, timeoutMs);
  } finally {
    if (tracked) window.dispatchEvent(new window.CustomEvent('ora-admin-request', { detail: -1 }));
  }
}

async function performRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 8000,
): Promise<ApiResponse<T>> {
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
      ...init,
      headers: { Accept: 'application/json', ...init.headers },
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(
        'Request timed out. Try again; no data was changed.',
        408,
      );
    }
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
      nickname_rules: NicknameRules;
      requires_nickname_activation: boolean;
      character: CharacterState;
      title: TitleState;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ nik, pin }),
      headers: { 'Content-Type': 'application/json' },
    }),
  logout: () =>
    request<{ logged_out: boolean }>('/auth/logout', { method: 'POST' }),
  me: () =>
    request<{
      participant: ParticipantData;
      nickname_rules: NicknameRules;
      stats: ParticipantStats;
      character: CharacterState;
      title: TitleState;
    }>(
      '/auth/me',
    ),
  characterCurrent: () => request<CharacterState>('/character/current'),
  wardrobe: () => request<CharacterState>('/character/wardrobe'),
  titles: () => request<TitleState>('/titles'),
  equipTitle: (titleId: string | null) =>
    request<TitleState>('/titles/equip', {
      method: 'PUT',
      body: JSON.stringify({ title_id: titleId }),
      headers: { 'Content-Type': 'application/json' },
    }),
  equipCharacter: (payload: {
    mode: 'AUTO' | 'CUSTOM';
    character_id?: string | null;
    primary_aura_id?: string | null;
    secondary_aura_id?: string | null;
    head_accessory_id?: string | null;
    wings_id?: string | null;
    aura?: AuraSelection | null;
    secondary_aura?: AuraSelection | null;
    head_effect_id?: string | null;
    storm_aura_id?: string | null;
  }) =>
    request<CharacterState>('/character/equipment', {
      method: 'PUT',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  updateProfile: (nickname: string) =>
    request<{ participant: ParticipantData }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ nickname }),
      headers: { 'Content-Type': 'application/json' },
    }),
  stravaVerificationStatus: () =>
    request<StravaVerificationStatus>('/strava/account/verification'),
  submitStravaVerification: (url: string) =>
    request<StravaVerificationStatus>('/strava/account/verification', {
      method: 'POST',
      body: JSON.stringify({ url }),
      headers: { 'Content-Type': 'application/json' },
    }, 95000),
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
  runFeatures: () =>
    request<{ features: RunFeatureFlags; verified: boolean }>('/run/features'),
  runActivityHistory: (limit = 20) =>
    request<{ activities: ActivityData[]; total: number }>(
      `/run/activity-history?limit=${limit}`,
    ),
  activityImportCapability: () =>
    request<{
      enabled: boolean;
      status: string;
      reason_code: string | null;
      message: string;
      method: string;
    }>('/activity-import/capability'),
  activityImportPreview: (url: string) =>
    request<{
      status: 'READY' | 'ALREADY_SYNCED';
      existing_activity_id: string | null;
      activity: {
        activity_id: string;
        athlete_id: string;
        athlete_name: string | null;
        activity_title: string | null;
        activity_type: string | null;
        start_date_utc: string | null;
        activity_date: string | null;
        distance_km: number | null;
        duration_seconds: number | null;
        elapsed_time_seconds: number | null;
        pace_seconds_per_km: number | null;
        elevation_gain_meters: number | null;
        source_url: string;
      };
    }>('/activity-import/preview', {
      method: 'POST',
      body: JSON.stringify({ url }),
      headers: { 'Content-Type': 'application/json' },
    }),
  activityImportSubmit: (url: string) =>
    request<{
      status: string;
      submission_id?: string;
      existing_activity_id?: string | null;
      activity: Record<string, unknown>;
    }>('/activity-import/submit', {
      method: 'POST',
      body: JSON.stringify({ url }),
      headers: { 'Content-Type': 'application/json' },
    }),
  activityImportHistory: () =>
    request<{
      items: Array<{
        id: string;
        source_url: string;
        status: string;
        user_message?: string | null;
        created_at: string;
        activity: Record<string, unknown>;
      }>;
    }>('/activity-import/history'),
  ocrImportCapability: () =>
    request<{
      enabled: boolean;
      method: string;
      message: string;
      quota: { limit: number; used: number; remaining: number };
    }>('/ocr-import/capability'),
  ocrImportUpload: (file: File) => {
    const body = new FormData();
    body.append('file', file);
    return request<{
      submission: {
        id: string;
        status: string;
        processing_status: string;
        activity: Record<string, unknown>;
        quota: { limit: number; used: number; remaining: number };
      };
    }>('/ocr-import/upload', { method: 'POST', body }, 60000);
  },
  ocrImportHistory: () =>
    request<{
      items: Array<{
        id: string;
        status: string;
        processing_status: string | null;
        validation_status: string | null;
        approval_status: string | null;
        created_at: string;
        activity: Record<string, unknown>;
        validation_reasons: string[];
        confidence: { overall?: number };
        failure_reason?: string | null;
      }>;
      quota: { limit: number; used: number; remaining: number };
    }>('/ocr-import/history'),
  ocrImportConfirm: (id: string) =>
    request<{ submission: Record<string, unknown> }>(
      `/ocr-import/${encodeURIComponent(id)}/confirm`,
      { method: 'POST' },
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
  guild: (ranking = 'SEASON') =>
    request<GuildData>(`/guild?ranking=${encodeURIComponent(ranking)}`),
  leaderboard: (scope = 'GLOBAL', metric = 'TOTAL_XP', ranking = 'SEASON') =>
    request<LeaderboardData>(
      `/leaderboard?scope=${scope}&metric=${metric}&ranking=${encodeURIComponent(ranking)}`,
    ),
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
  adminChangePassword: (payload: {
    current_password: string;
    new_password: string;
  }) =>
    request<{ changed: boolean }>('/admin/auth/password', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminUsers: () =>
    request<{
      items: Array<{
        id: string;
        username: string;
        role: string;
        active: boolean;
        must_change_password: boolean;
        last_login_at: string | null;
      }>;
    }>('/admin/users'),
  adminCreateUser: (payload: {
    username: string;
    temporary_password: string;
    role: string;
  }) =>
    request<{ id: string }>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminUpdateUser: (
    id: string,
    payload: { role?: string; active?: boolean; password?: string },
  ) =>
    request<{ id: string }>(`/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminDashboard: (fromDate = '', toDate = '') =>
    request<AdminDashboardData>(
      `/admin/dashboard?from_date=${encodeURIComponent(fromDate)}&to_date=${encodeURIComponent(toDate)}`,
    ),
  adminReports: (fromDate = '', toDate = '') =>
    request<AdminDashboardData>(
      `/admin/reports?from_date=${encodeURIComponent(fromDate)}&to_date=${encodeURIComponent(toDate)}`,
    ),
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
      gameplay_settings: AdminGameplaySettings;
    }>('/admin/master-data'),
  adminSeasons: () => request<AdminSeasonManagement>('/admin/seasons'),
  adminCreateSeason: (payload: {
    name: string;
    start_date: string;
    end_date: string;
  }) =>
    request<SeasonSnapshot>('/admin/seasons', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminUpdateSeason: (
    seasonId: string,
    payload: { name: string; start_date: string; end_date: string },
  ) =>
    request<SeasonSnapshot>(`/admin/seasons/${encodeURIComponent(seasonId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminActivateSeason: (seasonId: string) =>
    request<SeasonSnapshot>(
      `/admin/seasons/${encodeURIComponent(seasonId)}/activate`,
      { method: 'POST' },
    ),
  adminSeasonDetail: (seasonId: string) =>
    request<AdminSeasonSummary>(
      `/admin/seasons/${encodeURIComponent(seasonId)}`,
    ),
  adminSeasonTransitionPreview: (payload: {
    current_season_id: string;
    name: string;
    start_date: string;
    end_date: string;
  }) =>
    request<{
      current: AdminSeasonSummary;
      next: {
        season_number: number;
        name: string;
        start_date: string;
        end_date: string;
      };
      confirmation_text: string;
      lifetime_preserved: boolean;
    }>('/admin/seasons/transition-preview', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminSeasonTransition: (payload: {
    current_season_id: string;
    name: string;
    start_date: string;
    end_date: string;
    confirmation: string;
  }) =>
    request<{
      archived: AdminSeasonSummary;
      current: SeasonSnapshot;
    }>('/admin/seasons/transition', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminCharacters: () =>
    request<{
      active_version: number | null;
      active: AdminCharacterConfig[];
      draft_version: number | null;
      draft: AdminCharacterConfig[];
      assets: Array<{ id: string; label: string }>;
    }>('/admin/characters'),
  adminSaveCharacterDraft: (characters: AdminCharacterConfig[]) =>
    request<{
      active_version: number | null;
      active: AdminCharacterConfig[];
      draft_version: number | null;
      draft: AdminCharacterConfig[];
      assets: Array<{ id: string; label: string }>;
    }>('/admin/characters/draft', {
      method: 'POST',
      body: JSON.stringify({ characters }),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminPreviewCharacters: () =>
    request<{
      version: number;
      valid: boolean;
      error: string | null;
      characters: AdminCharacterConfig[];
    }>('/admin/characters/preview', { method: 'POST' }),
  adminApplyCharacters: (confirmed: boolean) =>
    request<{ version: number; affected_participants: number; status: string }>(
      '/admin/characters/apply',
      {
        method: 'POST',
        body: JSON.stringify({ confirmed }),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminCharacterAudit: () =>
    request<{
      items: Array<{
        id: string;
        actor: string;
        action: string;
        config_version: number | null;
        detail: Record<string, unknown> | null;
        created_at: string;
      }>;
    }>('/admin/characters/audit'),
  adminAuras: (filters: {
    q?: string;
    category?: string;
    rarity?: string;
    active?: string;
    slot?: string;
    limit?: number;
    offset?: number;
  } = {}) => {
    const params = new globalThis.URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params.set(key, String(value));
    });
    return request<{
      items: AdminAura[];
      total: number;
      limit: number;
      offset: number;
    }>(`/admin/auras?${params.toString()}`);
  },
  adminAuraUpdate: (
    auraId: string,
    payload: Partial<AdminAura> & { reset_visual_settings?: boolean },
  ) =>
    request<{ aura: AdminAura }>(`/admin/auras/${encodeURIComponent(auraId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminAuraGrant: (auraId: string, participantQuery: string) =>
    request<{ status: 'GRANTED' | 'ALREADY_OWNED'; aura: AdminAura; participant: { nik: string; nickname: string | null } }>(
      `/admin/auras/${encodeURIComponent(auraId)}/grant`,
      { method: 'POST', body: JSON.stringify({ participant_query: participantQuery }), headers: { 'Content-Type': 'application/json' } },
    ),
  adminAuraPreview: (auraId: string, characterId?: string) =>
    request<{
      aura: AdminAura;
      characters: AdminCharacterConfig[];
      selected_character: AdminCharacterConfig | null;
    }>(
      `/admin/auras/${encodeURIComponent(auraId)}/preview${
        characterId ? `?character_id=${encodeURIComponent(characterId)}` : ''
      }`,
    ),
  adminTitles: (filters: { q?: string; family?: string; display_type?: string; active?: string } = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    return request<{ items: AdminTitle[]; total: number }>(`/admin/titles?${params.toString()}`);
  },
  adminTitleCreate: (payload: Partial<AdminTitle> & { title_id: string; name: string; family: string; display_type: string; rarity: string }) =>
    request<{ title: AdminTitle }>('/admin/titles', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminTitleUpdate: (titleId: string, payload: Partial<AdminTitle>) =>
    request<{ title: AdminTitle }>(`/admin/titles/${encodeURIComponent(titleId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminTitleOwners: (titleId: string, query = '') =>
    request<{ items: Array<{ participant_id: string; nik: string; nickname: string | null; unlocked_at: string; unlock_source: string }> }>(
      `/admin/titles/${encodeURIComponent(titleId)}/owners?q=${encodeURIComponent(query)}`,
    ),
  adminTitleGrant: (titleId: string, participantQuery: string) =>
    request<{ status: string; title: TitleData; participant: { id: string; nik: string; nickname: string | null } }>(
      `/admin/titles/${encodeURIComponent(titleId)}/grant`,
      {
        method: 'POST',
        body: JSON.stringify({ participant_query: participantQuery }),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminCreateLevel: (payload: {
    level: number;
    name: string;
    required_total_xp: number;
    active?: boolean;
  }) =>
    request<{ level: number }>('/admin/levels', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminCreateConfiguration: (payload: {
    key: string;
    value: string;
    data_type?: string;
    description?: string;
    active?: boolean;
  }) =>
    request<{ key: string; version: number }>('/admin/configuration', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminPreviewGameplayXp: (payload: {
    distance_km: number;
    xp_per_km?: number;
  }) =>
    request<{
      distance_km: string;
      xp_per_km: string;
      raw_xp: string;
      xp_awarded: number;
      rounding: string;
      formula: string;
      minimum_valid_run_distance_km: string;
      daily_base_xp_cap_active: boolean;
      minimum_distance_to_earn_xp_active: boolean;
    }>('/admin/gameplay-settings/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminSaveGameplaySettings: (payload: {
    xp_per_km: number;
    minimum_valid_run_distance_km: number;
    gameplay_cutoff_date: string;
    ocr_daily_submission_limit: number;
    nickname_min_length: number;
    nickname_max_length: number;
    nickname_allow_spaces: boolean;
    nickname_allow_numbers: boolean;
  }) =>
    request<AdminGameplaySettings>('/admin/gameplay-settings', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminPreviewGameplayRecalculation: (cutoffDate: string) =>
    request<{
      status: string;
      cutoff_date: string;
      preview_fingerprint: string;
      activities_scanned: number;
      activities_affected: number;
      participants_affected: number;
      gameplay_eligible_activities: { current: number; after: number };
      history_only_activities: { current: number; after: number };
      permanent_xp_delta: number;
      gameplay_distance_delta_km: number;
      season_xp_delta: number;
      guild_contribution_delta_km: number;
      level_changes: number;
      level_up: number;
      level_down: number;
    }>('/admin/gameplay-settings/recalculation-preview', {
      method: 'POST',
      body: JSON.stringify({ cutoff_date: cutoffDate }),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminRecalculateGameplay: (cutoffDate: string, previewFingerprint: string) =>
    request<Record<string, unknown>>('/admin/gameplay-settings/recalculate', {
      method: 'POST',
      body: JSON.stringify({
        cutoff_date: cutoffDate,
        preview_fingerprint: previewFingerprint,
      }),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminCreateAttendanceReward: (payload: {
    event_id?: string;
    reward_type: string;
    milestone: number;
    xp_delta: number;
    status?: string;
  }) =>
    request<{ id: string }>('/admin/attendance-rewards', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminPreviewXpAdjustment: (payload: {
    participant_nik: string;
    direction: 'ADD' | 'DEDUCT';
    amount: number;
    reason: string;
  }) =>
    request<{
      previous_xp: number;
      resulting_xp: number;
      resulting_level: number;
    }>('/admin/xp-adjustments/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminCommitXpAdjustment: (payload: {
    participant_nik: string;
    direction: 'ADD' | 'DEDUCT';
    amount: number;
    reason: string;
    idempotency_key: string;
  }) =>
    request<unknown>('/admin/xp-adjustments', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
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
        description: string | null;
        status: string;
        sort_order: number;
        member_count: number;
        membership_history_count: number;
        total_xp: number;
        total_distance_km: number;
      }>;
    }>('/admin/guilds'),
  adminCreateGuild: (payload: {
    name: string;
    display_name?: string;
    description?: string;
    sort_order?: number;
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
    payload: {
      nickname?: string;
      status?: string;
      guild_id?: string;
      clear_guild?: boolean;
    },
  ) =>
    request<{ participant: AdminParticipant }>(
      `/admin/participants/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminResetParticipantPin: (id: string, newPin: string) =>
    request<{
      participant: AdminParticipant;
      sessions_revoked: number;
    }>(`/admin/participants/${encodeURIComponent(id)}/pin`, {
      method: 'POST',
      body: JSON.stringify({ new_pin: newPin }),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminArchiveParticipant: (id: string) =>
    request<{ archived: boolean; status: string; sessions_revoked: number }>(
      `/admin/participants/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  adminDeleteParticipant: (id: string) =>
    request<{
      deleted: boolean;
      participant_id: string;
      nik_masked: string;
      deleted_counts: Record<string, number>;
    }>(`/admin/participants/${encodeURIComponent(id)}/permanent`, {
      method: 'DELETE',
    }),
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
  adminUpdateGuild: (
    id: string,
    payload: {
      name?: string;
      display_name?: string;
      description?: string;
      sort_order?: number;
      status?: string;
    },
  ) =>
    request<unknown>(`/admin/guilds/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminDeleteGuild: (id: string) =>
    request<{ deleted: boolean }>(`/admin/guilds/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  adminGuildMembers: (id: string) =>
    request<{ items: AdminParticipant[] }>(
      `/admin/guilds/${encodeURIComponent(id)}/members`,
    ),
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
  adminStravaVerifications: (status = 'ALL', query = '', limit = 50, offset = 0) =>
    request<{
      items: Array<{
        id: string;
        participant_id: string | null;
        participant_nik: string | null;
        participant_nickname: string | null;
        athlete_id: string;
        athlete_name: string | null;
        activity_id: string | null;
        source_url: string | null;
        status: string;
        rejection_reason: string | null;
        submitted_at: string;
        reviewed_at: string | null;
        reviewed_by: string | null;
      }>;
      total: number;
      limit: number;
      offset: number;
    }>(
      `/admin/strava/verifications?status=${encodeURIComponent(status)}&q=${encodeURIComponent(query)}&limit=${limit}&offset=${offset}`,
    ),
  adminVerifyStravaVerification: (id: string, confirmChange = false) =>
    request<Record<string, unknown>>(
      `/admin/strava/verifications/${encodeURIComponent(id)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ confirm_change: confirmChange }),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminRejectStravaVerification: (id: string, reason: string) =>
    request<Record<string, unknown>>(
      `/admin/strava/verifications/${encodeURIComponent(id)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminRevokeStravaVerification: (id: string) =>
    request<Record<string, unknown>>(
      `/admin/strava/verifications/${encodeURIComponent(id)}/revoke`,
      { method: 'POST' },
    ),
  adminUnbindStravaVerification: (id: string) =>
    request<Record<string, unknown>>(
      `/admin/strava/verifications/${encodeURIComponent(id)}/unbind`,
      { method: 'POST' },
    ),
  adminCreateStravaAthlete: (payload: {
    athlete_id: string;
    athlete_name: string;
  }) =>
    request<{
      athlete_id: string;
      athlete_name: string;
      source: string;
    }>('/admin/strava/athletes', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminUpdateMapping: (
    id: string,
    payload: { active?: boolean; participant_id?: string },
  ) =>
    request<{
      id: string;
      active: boolean;
      status?: string;
      processed?: number;
      failed?: number;
    }>(`/admin/strava/mappings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminDeleteMapping: (id: string) =>
    request<{ id: string; active: boolean }>(
      `/admin/strava/mappings/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  adminMapAthlete: (payload: {
    athlete_id: string;
    participant_id?: string;
    participant_nik?: string;
    idempotency_key: string;
    confirmed: boolean;
  }) =>
    request<{
      status: string;
      mapping_id?: string;
      processed?: number;
      failed?: number;
    }>('/admin/strava/mappings', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminActivities: (
    fromDate = '',
    toDate = '',
    query = '',
    status = '',
    offset = 0,
    source = '',
  ) =>
    request<{
      items: ActivityData[];
      total: number;
      limit: number;
      offset: number;
    }>(
      `/admin/activities?from_date=${encodeURIComponent(fromDate)}&to_date=${encodeURIComponent(toDate)}&q=${encodeURIComponent(query)}&status=${encodeURIComponent(status)}&source=${encodeURIComponent(source)}&offset=${offset}`,
    ),
  adminActivityImports: (query = '', status = '', offset = 0) =>
    request<{
      items: Array<{
        id: string;
        activity_id: string;
        athlete_id: string;
        source_url: string;
        status: string;
        rejection_reason: string | null;
        failure_reason: string | null;
        created_at: string;
        nik: string | null;
        nickname: string | null;
        athlete_name: string | null;
        activity: Record<string, unknown>;
        extraction_report: ActivityImportExtractionReport;
      }>;
      total: number;
      limit: number;
      offset: number;
      status_counts: Record<string, number>;
    }>(
      `/admin/activity-imports?q=${encodeURIComponent(query)}&status=${encodeURIComponent(status)}&offset=${offset}`,
    ),
  adminOcrSubmissions: (query = '', validationStatus = '', approvalStatus = '') =>
    request<{
      items: Array<{
        id: string;
        status: string;
        validation_status: string | null;
        approval_status: string | null;
        created_at: string;
        participant_id: string | null;
        nik: string | null;
        nickname: string | null;
        guild: string | null;
        activity: Record<string, unknown>;
        validation_reasons: string[];
        raw_ocr_text: string | null;
      }>;
      total: number;
      summary: Record<string, number>;
    }>(
      `/admin/ocr-submissions?q=${encodeURIComponent(query)}&validation_status=${encodeURIComponent(validationStatus)}&approval_status=${encodeURIComponent(approvalStatus)}`,
    ),
  adminOcrApprove: (id: string, reason = '') =>
    request<Record<string, unknown>>(
      `/admin/ocr-submissions/${encodeURIComponent(id)}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({ reason: reason || undefined }),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminOcrBulkApprove: (ids: string[], reason = '') =>
    request<Record<string, unknown>>('/admin/ocr-submissions/bulk-approve', {
      method: 'POST',
      body: JSON.stringify({ submission_ids: ids, reason: reason || undefined }),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminOcrReject: (id: string, reason: string) =>
    request<Record<string, unknown>>(
      `/admin/ocr-submissions/${encodeURIComponent(id)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminApproveActivityImport: (id: string) =>
    request<Record<string, unknown>>(
      `/admin/activity-imports/${encodeURIComponent(id)}/approve`,
      { method: 'POST' },
    ),
  adminRejectActivityImport: (id: string, reason: string) =>
    request<Record<string, unknown>>(
      `/admin/activity-imports/${encodeURIComponent(id)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminRetryActivityImport: (id: string) =>
    request<Record<string, unknown>>(
      `/admin/activity-imports/${encodeURIComponent(id)}/retry`,
      { method: 'POST' },
    ),
  adminBulkRejectActivityImports: (submissionIds: string[], reason: string) =>
    request<{ items: Record<string, unknown>[]; count: number }>(
      '/admin/activity-imports/bulk-reject',
      {
        method: 'POST',
        body: JSON.stringify({ submission_ids: submissionIds, reason }),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminCreateActivity: (payload: {
    participant_nik: string;
    activity_date?: string;
    duration_minutes: number;
    distance_km: number;
    idempotency_key?: string;
  }) =>
    request<{ status: string; activity_id: string; xp_awarded: number }>(
      '/admin/activities',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminStravaAthletes: (
    query = '',
    status = '',
    guild = '',
    limit = 50,
    offset = 0,
  ) =>
    request<{
      items: Array<{
        athlete_id: string;
        athlete_name: string | null;
        source: string;
        participant: AdminParticipant | null;
        discovered_activity_count: number;
        last_seen_at: string | null;
        mapping_id: string | null;
        mapped: boolean;
        pending_activity_count: number;
        synced_activity_count: number;
      }>;
      total: number;
      mapped_count: number;
      unmapped_count: number;
    }>(
      `/admin/strava/athletes?q=${encodeURIComponent(query)}&status=${encodeURIComponent(status || 'ALL')}&guild=${encodeURIComponent(guild)}&limit=${limit}&offset=${offset}`,
    ),
  adminStravaActivityHistory: (
    query = '',
    status = '',
    guild = '',
    fromDate = '',
    toDate = '',
    limit = 50,
    offset = 0,
  ) =>
    request<{
      items: Array<{
        id: string;
        athlete_id: string | null;
        activity_id: string;
        athlete_name: string | null;
        participant_nik: string | null;
        participant_nickname: string | null;
        started_at: string | null;
        distance_km: number | null;
        duration_seconds: number | null;
        status: string;
         gameplay_eligible: boolean;
         history_only: boolean;
        processed_at: string | null;
        failure_reason: string | null;
        guild: string | null;
      }>;
      total: number;
    }>(
      `/admin/strava/activity-history?q=${encodeURIComponent(query)}&status=${encodeURIComponent(status || 'ALL')}&guild=${encodeURIComponent(guild)}&from_date=${encodeURIComponent(fromDate)}&to_date=${encodeURIComponent(toDate)}&limit=${limit}&offset=${offset}`,
    ),
  adminStravaControlStatus: () =>
    request<Record<string, unknown>>('/admin/strava/control/status'),
  adminStravaControlAccount: () =>
    request<StravaAccountResponse>('/admin/strava/control/account'),
  adminStravaControlUpdateAccount: (payload: {
    target_google_email?: string;
    auto_recovery_enabled?: boolean;
    max_recovery_attempts?: number;
    config_version?: number;
  }) =>
    request<StravaAccountPayload>(
      '/admin/strava/control/account',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      15000,
    ),
  adminStravaControlCheckSession: () =>
    request<StravaAccountPayload>(
      '/admin/strava/control/session/check',
      {
        method: 'POST',
      },
      95000,
    ),
  adminStravaControlReconnect: () =>
    request<StravaAccountPayload>(
      '/admin/strava/control/session/reconnect',
      {
        method: 'POST',
      },
      95000,
    ),
  adminStravaControlConfirmAccount: () =>
    request<StravaAccountPayload>(
      '/admin/strava/control/account/confirm',
      {
        method: 'POST',
      },
      30000,
    ),
  adminStravaControlRecoveryHistory: (limit = 10, offset = 0) =>
    request<StravaRecoveryHistoryResponse>(
      `/admin/strava/control/recovery-history?limit=${limit}&offset=${offset}`,
    ),
  adminStravaControlSync: (lookback_days: number) =>
    request<Record<string, unknown>>('/admin/strava/control/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lookback_days }),
    }),
  adminStravaControlJobStatus: (jobId: string) =>
    request<Record<string, unknown>>(
      `/admin/strava/control/jobs/${encodeURIComponent(jobId)}`,
    ),
  adminStravaControlJobResult: (jobId: string) =>
    request<Record<string, unknown>>(
      `/admin/strava/control/jobs/${encodeURIComponent(jobId)}/result`,
    ),
  adminStravaControlScheduler: () =>
    request<Record<string, unknown>>('/admin/strava/control/scheduler'),
  adminStravaControlRetry: (mode: 'pending' | 'unmapped') =>
    request<Record<string, unknown>>(
      `/admin/strava/control/retry?mode=${encodeURIComponent(mode)}`,
      { method: 'POST' },
    ),
  adminStravaControlUpdateScheduler: (payload: {
    enabled: boolean;
    interval_minutes: number;
    timezone: string;
    date_scope: string;
    config_version?: number;
  }) =>
    request<Record<string, unknown>>('/admin/strava/control/scheduler', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  adminUpdateActivity: (id: string, status: string, reason: string) =>
    request<ActivityData>(`/admin/activities/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminAttendance: () =>
    request<{
      items: Array<{
        id: string;
        event_name: string;
        participant_id: string;
        nik_masked: string;
        nickname: string | null;
        checked_in_at: string;
        validation_status: string;
        base_xp: number;
        streak_count: number;
        streak_bonus_xp: number;
        total_awarded_xp: number;
      }>;
    }>('/admin/attendance'),
  adminDivisions: () =>
    request<{
      items: Array<{
        id: string;
        code: string;
        name: string;
        active: boolean;
      }>;
    }>('/admin/divisions'),
  adminCreateDivision: (payload: {
    code: string;
    name: string;
    active?: boolean;
  }) =>
    request<{ id: string }>('/admin/divisions', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminUpdateDivision: (
    id: string,
    payload: { code?: string; name?: string; active?: boolean },
  ) =>
    request<{ id: string; active: boolean }>(
      `/admin/divisions/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminQuests: (query = '', period = 'ALL', active = 'ALL', archived = 'ALL') =>
    request<{
      items: Array<{
        id: string;
        name: string;
        quest_type: string;
        target_value: number;
        unit: string;
        reward_xp: number;
        reward_title_id?: string | null;
        reward_aura_id?: string | null;
        period_type: string;
        starts_at: string | null;
        ends_at: string | null;
        active: boolean;
        archived: boolean;
      }>;
    }>(
      `/admin/quests?q=${encodeURIComponent(query)}&period=${period}&active=${active}&archived=${archived}`,
    ),
  adminCreateQuest: (payload: {
    name: string;
    quest_type: string;
    target_value: number;
    unit: string;
    reward_xp: number;
    reward_title_id?: string | null;
    reward_aura_id?: string | null;
    period_type: string;
    starts_at?: string;
    ends_at?: string;
  }) =>
    request<{ id: string }>('/admin/quests', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    }),
  adminUpdateQuest: (
    id: string,
    payload: {
      name?: string;
      quest_type?: string;
      target_value?: number;
      unit?: string;
      reward_xp?: number;
      reward_title_id?: string | null;
      reward_aura_id?: string | null;
      period_type?: string;
      starts_at?: string;
      ends_at?: string;
      active?: boolean;
      archived?: boolean;
    },
  ) =>
    request<{ id: string; active: boolean }>(
      `/admin/quests/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminDuplicateQuest: (id: string) =>
    request<{ id: string }>(
      `/admin/quests/${encodeURIComponent(id)}/duplicate`,
      { method: 'POST' },
    ),
  adminDeleteQuest: (id: string) =>
    request<{ deleted: boolean; archived: boolean }>(
      `/admin/quests/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  adminEvents: () =>
    request<{
      items: Array<{
        id: string;
        name: string;
        starts_at: string;
        ends_at: string;
        status: string;
        count_for_streak: boolean;
        base_reward_xp: number;
      }>;
    }>('/admin/events'),
  adminCreateEvent: (payload: {
    name: string;
    starts_at: string;
    ends_at: string;
    count_for_streak: boolean;
    base_reward_xp: number;
  }) =>
    request<{ id: string; qr_token: string; qr_image: string }>(
      '/admin/events',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
  adminUpdateEvent: (
    id: string,
    payload: {
      name?: string;
      starts_at?: string;
      ends_at?: string;
      count_for_streak?: boolean;
      status?: string;
      regenerate_qr?: boolean;
      base_reward_xp?: number;
    },
  ) =>
    request<{ id: string; qr_image: string | null }>(
      `/admin/events/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
      },
    ),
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
