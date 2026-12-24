export type StravaJob = {
  job_id?: string;
  status?: string;
  phase?: string;
  request?: Record<string, unknown>;
  result?: StravaJobResult | null;
  summary?: Record<string, unknown>;
  ora?: StravaJobResult['ora'];
  error?: string | null;
  created_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
};

export type StravaJobResult = {
  summary?: Record<string, unknown>;
  ora?: {
    received?: unknown;
    inserted?: unknown;
    remote_summary?: Record<string, unknown>;
    statuses?: Array<Record<string, unknown>>;
  };
};

export const STRAVA_ACTIVE_JOB_STORAGE_KEY = 'ora.admin.strava.active-job';

export const STRAVA_STAGES = [
  { key: 'CHECKING_SESSION', label: 'Checking Strava session' },
  { key: 'RECOVERING_SESSION', label: 'Recovering session' },
  { key: 'LOADING_FEED', label: 'Loading club feed' },
  { key: 'EXTRACTING_FEED', label: 'Extracting activities' },
  { key: 'PROCESSING_DEDUPLICATION', label: 'Processing and deduplication' },
  { key: 'DELIVERING_TO_ORA', label: 'Delivering to ORA' },
  { key: 'FINALIZING', label: 'Finalizing synchronization' },
] as const;

export function isTerminalStravaJob(status: unknown) {
  return ['COMPLETED', 'FAILED', 'LOGIN_REQUIRED', 'CANCELLED'].includes(
    String(status ?? '').toUpperCase(),
  );
}

export function stravaJobStatusLabel(
  status: unknown,
  sessionState: unknown = undefined,
) {
  const normalized = String(status ?? '').toUpperCase();
  const session = String(sessionState ?? '').toUpperCase();
  if (
    normalized === 'LOGIN_REQUIRED' ||
    [
      'WAITING_FOR_LOGIN',
      'WAITING_FOR_CONFIRMATION',
      'ACCOUNT_MISMATCH',
    ].includes(session)
  ) {
    return 'LOGIN REQUIRED';
  }
  if (normalized === 'RECOVERING' || session === 'RECOVERING') {
    return 'RECOVERING SESSION';
  }
  if (normalized === 'COMPLETED') return 'COMPLETED';
  if (normalized === 'FAILED') return 'FAILED';
  if (normalized === 'CANCELLED') return 'CANCELLED';
  return 'RUNNING';
}

export function stravaStageKey(
  phase: unknown,
  status: unknown,
  sessionState: unknown = undefined,
) {
  const normalizedPhase = String(phase ?? '').toUpperCase();
  const normalizedStatus = String(status ?? '').toUpperCase();
  const normalizedSession = String(sessionState ?? '').toUpperCase();
  if (normalizedSession === 'RECOVERING' || normalizedPhase === 'RECOVERING') {
    return 'RECOVERING_SESSION';
  }
  if (
    normalizedStatus === 'LOGIN_REQUIRED' ||
    [
      'WAITING_FOR_LOGIN',
      'WAITING_FOR_CONFIRMATION',
      'ACCOUNT_MISMATCH',
    ].includes(normalizedSession)
  ) {
    return 'CHECKING_SESSION';
  }
  if (['PENDING', 'QUEUED', ''].includes(normalizedPhase)) {
    return 'CHECKING_SESSION';
  }
  if (
    normalizedPhase === 'SCRAPING' ||
    normalizedPhase === 'CHECKING_SESSION'
  ) {
    return 'CHECKING_SESSION';
  }
  if (normalizedPhase === 'LOADING_FEED') return 'LOADING_FEED';
  if (normalizedPhase === 'EXTRACTING_FEED') return 'EXTRACTING_FEED';
  if (normalizedPhase === 'SAVING_LOCAL') return 'PROCESSING_DEDUPLICATION';
  if (normalizedPhase === 'SYNCING_ORA') return 'DELIVERING_TO_ORA';
  if (['COMPLETED', 'PARTIAL_SUCCESS'].includes(normalizedPhase)) {
    return 'FINALIZING';
  }
  if (['FAILED', 'CANCELLED', 'LOGIN_REQUIRED'].includes(normalizedPhase)) {
    return 'FINALIZING';
  }
  return undefined;
}

export function stravaStageLabel(
  phase: unknown,
  status: unknown,
  sessionState: unknown = undefined,
) {
  const key = stravaStageKey(phase, status, sessionState);
  return (
    STRAVA_STAGES.find((stage) => stage.key === key)?.label ?? 'Synchronizing'
  );
}

export function numericValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function summaryNumber(
  summary: Record<string, unknown> | undefined,
  ...keys: string[]
) {
  for (const key of keys) {
    const value = numericValue(summary?.[key]);
    if (value !== null) return value;
  }
  return null;
}

export function stravaResultCounters(
  result: StravaJobResult | null | undefined,
) {
  const summary = result?.summary;
  const remote = result?.ora?.remote_summary;
  const statuses = result?.ora?.statuses ?? [];
  const statusCount = (name: string) =>
    statuses.filter((item) => String(item.status ?? '').toUpperCase() === name)
      .length;
  const discovered = summaryNumber(
    summary,
    'feed_items_found',
    'raw_activities_discovered',
  );
  const unique = summaryNumber(summary, 'unique_activities');
  const duplicates = summaryNumber(summary, 'duplicates_skipped');
  const pendingMapping =
    numericValue(remote?.UNMAPPED) ??
    (statuses.length ? statusCount('UNMAPPED') : null);
  const failed =
    (numericValue(remote?.FAILED) ?? 0) +
    (numericValue(remote?.INVALID) ?? 0) +
    (summaryNumber(summary, 'invalid_records') ?? 0);
  const oraDuplicates = statuses.length ? statusCount('DUPLICATE') : null;
  const delivered = statuses.length
    ? statusCount('NEW')
    : numericValue(result?.ora?.inserted);
  return {
    discovered,
    unique,
    newActivities: summaryNumber(summary, 'new_records_saved'),
    duplicates,
    delivered,
    oraDuplicates,
    pendingMapping,
    failed: result ? failed : null,
    durationSeconds: summaryNumber(summary, 'execution_duration_seconds'),
  };
}
