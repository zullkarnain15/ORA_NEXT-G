export interface ApiMeta {
  request_id: string;
}

export interface ApiResponse<T> {
  data: T;
  meta: ApiMeta;
}

export interface HealthData {
  status: string;
  service: string;
  uptime_seconds: number;
}

export interface ReadinessData {
  status: string;
  ready: boolean;
  scope: string;
  checks: { application: string; database: string; schema?: string };
}

export interface VersionData {
  name: string;
  version: string;
}

export interface ParticipantData {
  id: string;
  nik: string;
  nickname: string | null;
  status: string;
  division: string | null;
  guild: string | null;
}

export interface ParticipantStats {
  total_xp: number;
  current_level: number;
  current_level_name: string;
  next_level_xp: number | null;
  total_activities: number;
  total_distance_km: number;
  total_duration_seconds: number;
}

export interface QuestData {
  id: string;
  name: string;
  quest_type: string;
  target_value: number;
  unit: string;
  reward_xp: number;
  period_type: string;
  starts_at: string | null;
  ends_at: string | null;
  progress: number;
  progress_percent: number;
  completed: boolean;
  claimed: boolean;
  claim_id: string | null;
  claimable: boolean;
  claim_blocked_reason: string | null;
}

export interface ActivityData {
  id: string;
  activity_id: string | null;
  source_system: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  distance_km: number;
  avg_pace_seconds_per_km: number | null;
  status: string;
  source_url: string | null;
}

export interface GuildData {
  status: string;
  guild: {
    id: string;
    name: string;
    member_count: number;
    total_xp: number;
    total_distance_km: number;
    total_activities: number;
  } | null;
  members: Array<{ nickname: string; total_xp: number; current_level: number }>;
}

export interface LeaderboardData {
  scope: string;
  metric: string;
  entries: Array<{
    rank: number;
    nickname: string;
    total_xp: number;
    total_distance_km: number;
    total_activities: number;
    current_level: number;
  }>;
  current_user_rank: number | null;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}
