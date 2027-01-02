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

export type TitleFamily = 'CLASSIC' | 'ROYAL' | 'ELEMENTAL';
export type TitleDisplayType = 'TEXT' | 'NAMEPLATE';
export type TitleRarity =
  | 'COMMON'
  | 'UNCOMMON'
  | 'RARE'
  | 'EPIC'
  | 'LEGENDARY'
  | 'MYTHIC';
export type TitleUnlockMethod = 'LEVEL' | 'QUEST_REWARD' | 'MANUAL_GRANT';

export interface TitleData {
  id: string;
  title_id: string;
  name: string;
  description?: string | null;
  family: string;
  display_type: TitleDisplayType;
  rarity: string;
  nameplate_asset_ref?: string | null;
  nameplate_text_safe_area?: { x: number; y: number; width: number; height: number } | null;
  text_color?: string | null;
  text_gradient?: { angleDeg?: number; colors?: string[] } | null;
  text_outline?: { color?: string; width?: number } | null;
  glow_config?: { enabled?: boolean; color?: string; blur?: number } | null;
  ornament?: string | null;
  unlock_method: TitleUnlockMethod | string;
  unlock_config?: { minimum_level?: number } | null;
  required_level?: number | null;
  enabled: boolean;
  sort_order: number;
  unlocked: boolean;
  equipped: boolean;
  locked_reason?: string | null;
  owner_count?: number;
}

export interface TitleState {
  active_title: TitleData | null;
  catalog: TitleData[];
  owned_count: number;
  level: number;
}

export interface CharacterEvolutionData {
  id: string;
  name: string;
  min_level: number;
  max_level: number | null;
  theme_color: string;
  visual_effect: string | null;
  sprite_asset: string;
  enabled: boolean;
  sort_order: number;
  unlocked?: boolean;
  eligible?: boolean;
  equipped?: boolean;
  locked_reason?: string | null;
  fallback?: boolean;
  default_aura?: AuraSelection | null;
  secondary_aura?: AuraSelection | null;
  aura?: AuraSelection | null;
}

export const AURA_TYPES = ['flame', 'power', 'shield', 'orbit', 'sparkle'] as const;
export const AURA_COLORS = ['blue', 'green', 'red', 'gold'] as const;
export const COSMETIC_COLORS = ['blue', 'green', 'red', 'gold', 'orange', 'default'] as const;

export type AuraType = (typeof AURA_TYPES)[number];
export type AuraColor = (typeof AURA_COLORS)[number];
export type CosmeticColor = (typeof COSMETIC_COLORS)[number];
export const HEAD_EFFECT_TYPES = ['halo', 'crown'] as const;
export type HeadEffectType = (typeof HEAD_EFFECT_TYPES)[number];
export const STORM_AURA_TYPES = ['storm'] as const;
export type StormAuraType = (typeof STORM_AURA_TYPES)[number];
export const WINGS_TYPES = ['wings'] as const;
export type WingsType = (typeof WINGS_TYPES)[number];
export type CosmeticType = AuraType | HeadEffectType | StormAuraType | WingsType;
export type CosmeticSlot = 'PRIMARY_AURA' | 'SECONDARY_AURA' | 'HEAD_ACCESSORY' | 'WINGS';

export interface AuraSelection {
  type: CosmeticType;
  color: CosmeticColor;
  aura_id?: string;
  name?: string;
  animation_fps?: number;
  animation_loop?: boolean;
  display_scale?: number;
  display_width?: number;
  display_height?: number;
  opacity?: number;
  offset_x?: number;
  offset_y?: number;
  render_layer?: 'behind-character' | 'above-character';
}

export interface AuraOption extends AuraSelection {
  id: string;
  label: string;
  name?: string;
  category?: string;
  rarity?: string;
  description?: string | null;
  active?: boolean;
  required_level?: number | null;
  unlock_condition?: string;
  auto_equip_priority?: number;
  asset_ref?: string | null;
  slot?: CosmeticSlot;
  display_order?: number;
  unlocked: boolean;
  equipped: boolean;
  locked_reason?: string | null;
}

export interface CharacterState {
  version: number;
  level: number;
  mode: 'AUTO' | 'CUSTOM';
  current: CharacterEvolutionData & { fallback: boolean };
  collection: CharacterEvolutionData[];
  unlocked_count: number;
  primary_aura?: AuraSelection | null;
  equipped_aura: AuraSelection | null;
  secondary_aura: AuraSelection | null;
  head_accessory?: AuraSelection | null;
  equipped_head_effect?: AuraSelection | null;
  equipped_storm_aura?: AuraSelection | null;
  wings?: AuraSelection | null;
  equipped_wings?: AuraSelection | null;
  primary_aura_catalog?: AuraOption[];
  secondary_aura_catalog?: AuraOption[];
  head_accessory_catalog?: AuraOption[];
  aura_catalog: AuraOption[];
  head_effect_catalog?: AuraOption[];
  storm_aura_catalog?: AuraOption[];
  wings_catalog?: AuraOption[];
  aura_unlocked_count?: number;
  head_effect_unlocked_count?: number;
  wings_unlocked_count?: number;
}

export interface ParticipantStats {
  total_xp: number;
  current_level: number;
  current_level_name: string;
  current_level_xp: number;
  next_level_xp: number | null;
  total_activities: number;
  total_distance_km: number;
  total_duration_seconds: number;
  season?: SeasonSnapshot | null;
}

export interface SeasonSnapshot {
  id: string;
  season_number: number;
  name: string;
  start_date: string;
  end_date: string;
  status: string;
  season_xp: number;
  season_distance_km: number;
  season_activity_count: number;
  rank: number | null;
}

export interface QuestData {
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
  activity_type?: string | null;
  source_system: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  duration_minutes?: number;
  distance_km: number;
  avg_pace_seconds_per_km: number | null;
  status: string;
  gameplay_eligible: boolean;
  history_only: boolean;
  source_url: string | null;
  participant_id?: string | null;
  nickname?: string | null;
  nik?: string;
  guild?: string | null;
  xp_awarded?: number;
  source_label?: string;
}

export interface RunFeatureFlags {
  LIVE_RUN_ENABLED: boolean;
  ACTIVITY_IMPORT_ENABLED: boolean;
  ATTENDANCE_ENABLED: boolean;
  ACTIVITY_HISTORY_ENABLED: boolean;
  OCR_SUBMISSION_ENABLED: boolean;
}

export interface NicknameRules {
  min_length: number;
  max_length: number;
  allow_spaces: boolean;
  allow_numbers: boolean;
}

export interface GameplaySettingField {
  value: string | number | boolean | null;
  active: boolean;
  editable: boolean;
  unit: string;
  description: string;
}

export interface AdminGameplaySettings {
  experience_rules: {
    xp_per_km: GameplaySettingField;
    daily_base_xp_cap: GameplaySettingField;
  };
  activity_requirements: {
    gameplay_cutoff_date: GameplaySettingField;
    minimum_valid_run_distance_km: GameplaySettingField;
    minimum_distance_to_earn_xp: GameplaySettingField;
    ocr_daily_submission_limit: GameplaySettingField;
  };
  adventurer_settings: NicknameRules & { description: string };
  configuration_audit: Array<{
    key: string;
    status: string;
    consumers: string[];
  }>;
}

export interface GuildData {
  status: string;
  ranking?: 'SEASON' | 'LIFETIME' | string;
  season?: SeasonSnapshot | null;
  guild: {
    id: string;
    name: string;
    emblem: string;
    member_count: number;
    total_xp: number;
    total_distance_km: number;
    total_activities: number;
    season_xp?: number;
    season_distance_km?: number;
    season_activity_count?: number;
  } | null;
  members: Array<{
    nickname: string;
    total_xp: number;
    current_level: number;
    total_distance_km: number;
  }>;
  guild_rankings: Array<{
    rank: number;
    id: string;
    emblem: string;
    name: string;
    member_count: number;
    total_xp: number;
    total_distance_km: number;
    season_xp?: number;
    season_distance_km?: number;
    season_activity_count?: number;
  }>;
}

export interface LeaderboardData {
  scope: string;
  metric: string;
  ranking?: 'SEASON' | 'LIFETIME' | string;
  season?: SeasonSnapshot | null;
  entries: Array<{
    rank: number;
    nickname: string;
    nik: string;
    guild: string | null;
    guild_emblem: string;
    total_xp: number;
    total_distance_km: number;
    total_activities: number;
    current_level: number;
    season_xp?: number;
    season_distance_km?: number;
    season_activity_count?: number;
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

export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'VIEWER';

export interface AdminSessionData {
  actor: string;
  role: AdminRole;
  permissions: string[];
  expires_in_seconds?: number;
  must_change_password?: boolean;
}

export interface AdminCharacterConfig {
  id: string;
  name: string;
  min_level: number;
  max_level: number | null;
  theme_color: string;
  visual_effect: string | null;
  sprite_asset: string;
  asset_id?: string | null;
  enabled: boolean;
  sort_order: number;
  default_aura_type?: AuraType | null;
  default_aura_color?: AuraColor | null;
  secondary_aura_type?: AuraType | null;
  secondary_aura_color?: AuraColor | null;
}

export interface AdminCharacterAssetOption {
  id: string;
  label: string;
}

export interface AdminAura {
  id: string;
  aura_id: string;
  type: CosmeticType;
  color: CosmeticColor;
  label: string;
  name: string;
  category: string;
  rarity: string;
  description: string | null;
  active: boolean;
  auto_equip_priority: number;
  unlock_condition: 'MINIMUM_LEVEL';
  required_level: number | null;
  animation_fps: number;
  animation_loop: boolean;
  display_scale: number;
  display_width: number;
  display_height: number;
  opacity: number;
  offset_x: number;
  offset_y: number;
  render_layer: 'behind-character' | 'above-character';
  asset_ref: string | null;
  slot: CosmeticSlot;
  display_order: number;
  unlocked?: boolean;
  equipped?: boolean;
  locked_reason?: string | null;
}

export interface AdminTitle extends TitleData {
  owner_count: number;
}

export interface AdminParticipant {
  participant_id: string;
  id: string;
  nik_masked: string;
  nik?: string;
  nickname: string | null;
  status: string;
  guild: string | null;
  guild_id: string | null;
  division: string | null;
  current_level: number;
  total_xp: number;
  total_distance_km: number;
  total_activities: number;
}

export interface AdminDashboardData {
  active_participants: number;
  total_activities: number;
  total_distance_km: number;
  guild_count: number;
  generated_at: string;
}

export interface AdminMappingData {
  id: string;
  athlete_id: string;
  participant: AdminParticipant;
  active: boolean;
  mapped_by: string;
}
