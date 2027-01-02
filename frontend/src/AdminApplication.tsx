import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  api,
  type AdminSeasonManagement,
  type AdminSeasonSummary,
  type StravaAccountPayload,
  type StravaAccountResponse,
} from './api';
import { filterCharacterEvolutionRows } from './characterEvolution';
import { Panel, PixelButton, PixelDialog, Status } from './ui/Pixel';
import { CharacterRenderer, type CharacterAnimationState } from './ui/CharacterRenderer';
import { AuraManagement } from './AuraManagement';
import { TitleManagement } from './TitleManagement';
import { GameplaySettings } from './GameplaySettings';
import {
  STRAVA_ACTIVE_JOB_STORAGE_KEY,
  STRAVA_STAGES,
  isTerminalStravaJob,
  numericValue,
  stravaJobStatusLabel,
  stravaResultCounters,
  stravaStageKey,
  stravaStageLabel,
  type StravaJob,
} from './stravaProgress';
import type {
  AdminDashboardData,
  AdminCharacterConfig,
  AdminCharacterAssetOption,
  AdminParticipant,
  AdminSessionData,
  AdminTitle,
  ActivityData,
  CharacterEvolutionData,
} from './types';
import './prototype/prototype.css';
import './styles/character-system.css';

type Tab =
  | 'dashboard'
  | 'participants'
  | 'guilds'
  | 'import'
  | 'mapping'
  | 'activities'
  | 'quests'
  | 'events'
  | 'reports'
  | 'master-data'
  | 'aura-management'
  | 'title-management'
  | 'admin-users'
  | 'audit';

const ADMIN_TABS: Tab[] = ['dashboard', 'participants', 'guilds', 'import', 'mapping', 'activities', 'quests', 'events', 'reports', 'master-data', 'aura-management', 'title-management', 'admin-users', 'audit'];

function savedAdminTab(): Tab {
  try {
    const value = window.sessionStorage.getItem('ora.admin.active-tab');
    return ADMIN_TABS.find((tab) => tab === value) ?? 'dashboard';
  } catch {
    return 'dashboard';
  }
}

const RUN_FEATURES = [
  {
    key: 'LIVE_RUN_ENABLED',
    name: 'Live Run',
    description: 'Participant GPS run controls.',
    defaultEnabled: false,
  },
  {
    key: 'ACTIVITY_IMPORT_ENABLED',
    name: 'Strava Activity Import',
    description: 'Participant Strava activity submission.',
    defaultEnabled: true,
  },
  {
    key: 'ATTENDANCE_ENABLED',
    name: 'Attendance',
    description: 'Participant event QR check-in from Home.',
    defaultEnabled: true,
  },
  {
    key: 'ACTIVITY_HISTORY_ENABLED',
    name: 'Activity History',
    description: 'Participant Run activity history.',
    defaultEnabled: true,
  },
  {
    key: 'OCR_SUBMISSION_ENABLED',
    name: 'OCR Submission',
    description: 'Participant screenshot activity submission using OCR.',
    defaultEnabled: false,
  },
] as const;

function configurationEnabled(value: string | undefined, fallback: boolean) {
  return value === undefined
    ? fallback
    : ['1', 'true', 'yes', 'on', 'enabled'].includes(
        value.trim().toLowerCase(),
      );
}

function formatExtractedActivityDate(value: unknown) {
  if (typeof value !== 'string' || !value) return 'N/A';
  const date = new Date(`${value}T00:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatOcrDuration(value: unknown) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return 'N/A';
  return `${Math.round(seconds / 60)} menit`;
}

function ocrReviewStatus(status: string, approvalStatus: string | null) {
  if (status === 'PENDING_REVIEW') return 'SUBMITTED';
  return approvalStatus || status;
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Admin request failed.';
}

function newAdminIdempotencyKey(prefix: string) {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `${prefix}-${uuid ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

function SeasonManagement({ session }: { session: AdminSessionData }) {
  const [data, setData] = useState<AdminSeasonManagement | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftStartDate, setDraftStartDate] = useState('');
  const [draftEndDate, setDraftEndDate] = useState('');
  const [nextName, setNextName] = useState('');
  const [nextStartDate, setNextStartDate] = useState('');
  const [nextEndDate, setNextEndDate] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof api.adminSeasonTransitionPreview>>['data'] | null>(null);
  const [detail, setDetail] = useState<AdminSeasonSummary | null>(null);
  const canWrite = session.permissions.includes('config.write');
  const isSuperAdmin = session.role === 'SUPER_ADMIN';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.adminSeasons();
      setData(result.data);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const startNewDraft = () => {
    setEditingId(null);
    setDraftName('');
    setDraftStartDate('');
    setDraftEndDate('');
    setNotice('');
  };

  const editDraft = (draft: AdminSeasonManagement['drafts'][number]) => {
    setEditingId(draft.id);
    setDraftName(draft.name);
    setDraftStartDate(draft.start_date);
    setDraftEndDate(draft.end_date);
    setNotice('');
  };

  const saveDraft = async (event: FormEvent) => {
    event.preventDefault();
    setBusy('draft');
    setError('');
    setNotice('');
    try {
      let resultNotice = 'Draft season created.';
      if (editingId) {
        await api.adminUpdateSeason(editingId, { name: draftName, start_date: draftStartDate, end_date: draftEndDate });
        resultNotice = 'Draft season updated.';
      } else {
        await api.adminCreateSeason({ name: draftName, start_date: draftStartDate, end_date: draftEndDate });
      }
      await load();
      startNewDraft();
      setNotice(resultNotice);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy('');
    }
  };

  const activateDraft = async (seasonId: string) => {
    setBusy(`activate-${seasonId}`);
    setError('');
    try {
      await api.adminActivateSeason(seasonId);
      setNotice('Season activated.');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy('');
    }
  };

  const previewTransition = async (event: FormEvent) => {
    event.preventDefault();
    if (!data?.current) return;
    setBusy('preview');
    setError('');
    try {
      const result = await api.adminSeasonTransitionPreview({
        current_season_id: data.current.id,
        name: nextName,
        start_date: nextStartDate,
        end_date: nextEndDate,
      });
      setPreview(result.data);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy('');
    }
  };

  const transition = async () => {
    if (!data?.current || confirmation !== 'RESET SEASON') return;
    setBusy('transition');
    setError('');
    try {
      await api.adminSeasonTransition({
        current_season_id: data.current.id,
        name: nextName,
        start_date: nextStartDate,
        end_date: nextEndDate,
        confirmation,
      });
      setNotice('Season transition completed. Lifetime progression was preserved.');
      setConfirmation('');
      setPreview(null);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy('');
    }
  };

  const showDetail = async (seasonId: string) => {
    setBusy(`detail-${seasonId}`);
    setError('');
    try {
      const result = await api.adminSeasonDetail(seasonId);
      setDetail(result.data);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="admin-season-management">
      {loading && <Status kind="loading">LOADING SEASON DATA...</Status>}
      {error && <Status kind="error">{error}</Status>}
      {notice && <Status kind="empty">{notice}</Status>}
      {!loading && data?.current && (
        <Panel title="CURRENT SEASON" icon="trophy.png">
          <div className="admin-season-current-grid">
            <div>
              <span className="admin-season-label">SEASON {data.current.season_number}</span>
              <strong>{data.current.name}</strong>
              <span>{data.current.start_date} → {data.current.end_date}</span>
            </div>
            <span className={`admin-status admin-season-status admin-season-status--${data.current.status.toLowerCase()}`}>
              {data.current.status}
            </span>
            <div className="admin-season-metrics">
              <span><strong>{data.current.total_participants}</strong> PARTICIPANTS</span>
              <span><strong>{data.current.total_xp}</strong> XP</span>
              <span><strong>{data.current.total_distance_km.toFixed(1)}</strong> KM</span>
            </div>
          </div>
        </Panel>
      )}
      {canWrite && (
        <Panel title={editingId ? 'EDIT DRAFT SEASON' : 'SEASON CONFIGURATION'} icon="level.png">
          <form className="admin-form-grid admin-season-form" onSubmit={(event) => void saveDraft(event)}>
            <label htmlFor="season-name">NAME<input id="season-name" value={draftName} onChange={(event) => setDraftName(event.target.value)} required /></label>
            <label htmlFor="season-start">START DATE<input id="season-start" type="date" value={draftStartDate} onChange={(event) => setDraftStartDate(event.target.value)} required /></label>
            <label htmlFor="season-end">END DATE<input id="season-end" type="date" value={draftEndDate} onChange={(event) => setDraftEndDate(event.target.value)} required /></label>
            <div className="admin-season-actions">
              <button className="admin-button" type="submit" disabled={busy !== ''}>
                {busy === 'draft' ? 'SAVING...' : editingId ? 'SAVE DRAFT' : 'CREATE DRAFT'}
              </button>
              {editingId && <button className="admin-button secondary" type="button" onClick={startNewDraft}>CANCEL</button>}
            </div>
          </form>
          <p className="admin-season-help">Season dates use Asia/Jakarta activity dates. Lifetime XP and history remain unchanged.</p>
        </Panel>
      )}
      {!loading && data?.drafts.map((draft) => (
        <Panel title={`DRAFT · SEASON ${draft.season_number}`} icon="level.png" key={draft.id}>
          <div className="admin-season-draft-row">
            <div><strong>{draft.name}</strong><span>{draft.start_date} → {draft.end_date}</span></div>
            <div className="admin-season-actions">
              {canWrite && <button className="admin-button" type="button" onClick={() => editDraft(draft)}>EDIT</button>}
              {isSuperAdmin && <button className="admin-button" type="button" disabled={busy !== ''} onClick={() => void activateDraft(draft.id)}>{busy === `activate-${draft.id}` ? 'ACTIVATING...' : 'ACTIVATE'}</button>}
            </div>
          </div>
        </Panel>
      ))}
      {!loading && data?.current && isSuperAdmin && (
        <Panel title="RESET & START NEW SEASON" icon="lock.png">
          <form className="admin-season-transition" onSubmit={(event) => void previewTransition(event)}>
            <p>Preview the archive snapshot before starting the next season. Lifetime progression is preserved.</p>
            <label htmlFor="next-season-name">NEXT SEASON NAME<input id="next-season-name" value={nextName} onChange={(event) => setNextName(event.target.value)} required /></label>
            <label htmlFor="next-season-start">START DATE<input id="next-season-start" type="date" value={nextStartDate} onChange={(event) => setNextStartDate(event.target.value)} required /></label>
            <label htmlFor="next-season-end">END DATE<input id="next-season-end" type="date" value={nextEndDate} onChange={(event) => setNextEndDate(event.target.value)} required /></label>
            <button className="admin-button" type="submit" disabled={busy !== ''}>{busy === 'preview' ? 'PREVIEWING...' : 'PREVIEW NEW SEASON'}</button>
          </form>
          {preview && (
            <div className="admin-season-preview">
              <strong>ARCHIVE {preview.current.name} → START {preview.next.name}</strong>
              <span>{preview.current.total_participants} participants · {preview.current.total_xp} XP · {preview.current.total_distance_km.toFixed(1)} KM archived</span>
              <label htmlFor="season-confirmation">TYPE RESET SEASON TO CONFIRM<input id="season-confirmation" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="RESET SEASON" /></label>
              <button className="admin-button danger" type="button" disabled={busy !== '' || confirmation !== 'RESET SEASON'} onClick={() => void transition()}>
                {busy === 'transition' ? 'RESETTING...' : 'RESET SEASON'}
              </button>
            </div>
          )}
        </Panel>
      )}
      {!loading && data?.history.length ? (
        <Panel title="SEASON HISTORY" icon="adventure.png">
          {data.history.map((item) => (
            <div className="admin-season-history-row" key={item.id}>
              <div><strong>SEASON {item.season_number} · {item.name}</strong><span>{item.start_date} → {item.end_date}</span></div>
              <div className="admin-season-actions"><span className="admin-status">ARCHIVED</span><button className="admin-button" type="button" disabled={busy !== ''} onClick={() => void showDetail(item.id)}>DETAIL</button></div>
            </div>
          ))}
        </Panel>
      ) : null}
      {detail && (
        <Panel title={`ARCHIVED DETAIL · SEASON ${detail.season_number}`} icon="trophy.png">
          <div className="admin-season-metrics"><span><strong>{detail.total_participants}</strong> PARTICIPANTS</span><span><strong>{detail.total_xp}</strong> XP</span><span><strong>{detail.total_distance_km.toFixed(1)}</strong> KM</span></div>
          <button className="admin-button secondary" type="button" onClick={() => setDetail(null)}>CLOSE DETAIL</button>
        </Panel>
      )}
    </div>
  );
}

function normalizeAdminSession(
  data: Partial<AdminSessionData> | null | undefined,
): AdminSessionData {
  return {
    actor: data?.actor ?? '',
    role: data?.role ?? 'VIEWER',
    permissions: Array.isArray(data?.permissions) ? data.permissions : [],
    expires_in_seconds: data?.expires_in_seconds,
    must_change_password: Boolean(data?.must_change_password),
  };
}

class AdminErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="admin-center">
          <main className="admin-error-state" role="alert">
            <Status kind="error">
              Admin Center could not render this view. No data was changed.
            </Status>
            <button
              className="admin-button"
              type="button"
              onClick={() => window.location.assign('/admin/')}
            >
              REOPEN ADMIN CENTER
            </button>
          </main>
        </div>
      );
    }
    return this.props.children;
  }
}

function AdminLogin({
  onLogin,
}: {
  onLogin: (session: AdminSessionData) => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(
        normalizeAdminSession((await api.adminLogin(username, password)).data),
      );
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="admin-center">
      <main className="admin-login">
        <p className="admin-kicker">ORA ADMIN CENTER</p>
        <h1>SECURE OPERATIONS</h1>
        <Panel title="ADMIN SIGN-IN" icon="lock.png">
          {error && <Status kind="error">{error}</Status>}
          <form onSubmit={(event) => void submit(event)}>
            <label htmlFor="admin-username">USERNAME</label>
            <input
              id="admin-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
            />
            <label htmlFor="admin-password">PASSWORD</label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
            <button className="admin-button" type="submit" disabled={busy}>
              {busy ? 'CHECKING...' : 'ENTER ADMIN CENTER'}
            </button>
          </form>
        </Panel>
      </main>
    </div>
  );
}

function AdminPasswordChange({
  session,
  onChanged,
}: {
  session: AdminSessionData;
  onChanged: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.adminChangePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      onChanged();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="admin-center">
      <main className="admin-login">
        <p className="admin-kicker">ORA ADMIN CENTER</p>
        <h1>SET YOUR PASSWORD</h1>
        <Panel title="TEMPORARY PASSWORD REQUIRED" icon="lock.png">
          <p>
            Signed in as {session.actor}. Choose a private password before
            continuing.
          </p>
          {error && <Status kind="error">{error}</Status>}
          <form onSubmit={(event) => void submit(event)}>
            <label htmlFor="admin-current-password">CURRENT PASSWORD</label>
            <input
              id="admin-current-password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
            <label htmlFor="admin-new-password">NEW PASSWORD</label>
            <input
              id="admin-new-password"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
            <button className="admin-button" type="submit" disabled={busy}>
              {busy ? 'SAVING...' : 'SAVE PASSWORD'}
            </button>
          </form>
        </Panel>
      </main>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="admin-kpi">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function localDateLabel(value: string) {
  if (!value) return 'Choose a date';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

function parseFriendlyDate(value: string) {
  const match = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(value.trim());
  if (!match) return undefined;
  const [, day, month, year] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day));
  if (
    parsed.getFullYear() !== Number(year) ||
    parsed.getMonth() !== Number(month) - 1 ||
    parsed.getDate() !== Number(day)
  )
    return undefined;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function jakartaIso(date: string, time: string, endOfDay = false) {
  if (!date) return undefined;
  return `${date}T${time || (endOfDay ? '23:59' : '00:00')}:00+07:00`;
}

function todayJakartaDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const value = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${value.year}-${value.month}-${value.day}`;
}

function formatPace(secondsPerKm: number | null | undefined) {
  if (secondsPerKm == null || !Number.isFinite(secondsPerKm)) return '—';
  const rounded = Math.max(0, Math.round(secondsPerKm));
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')} / KM`;
}

function formatDurationMinutes(seconds: number) {
  return `${(seconds / 60).toFixed(1)} min`;
}

type StravaControlData = {
  server?: string;
  session?: Record<string, unknown>;
  sync?: Record<string, unknown>;
  scheduler?: Record<string, unknown>;
  ora?: Record<string, unknown>;
  active_job?: StravaJob | null;
};

type StravaRecoveryHistoryItem = Awaited<
  ReturnType<typeof api.adminStravaControlRecoveryHistory>
>['data']['items'][number];

function displayValue(value: unknown, fallback = '—') {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
}

function stravaSessionLabel(session: Record<string, unknown> | undefined) {
  const state = String(session?.state ?? '').toUpperCase();
  const authState = String(session?.auth_state ?? '').toLowerCase();
  const lifecycle = String(
    session?.lifecycle_state ?? session?.state ?? '',
  ).toUpperCase();
  if (lifecycle === 'RECOVERING') return 'RECOVERING';
  if (lifecycle === 'CONNECTED') return 'CONNECTED';
  if (lifecycle === 'EXPIRED' || authState === 'expired') return 'EXPIRED';
  if (
    [
      'WAITING_FOR_LOGIN',
      'WAITING_FOR_CONFIRMATION',
      'ACCOUNT_MISMATCH',
    ].includes(lifecycle) ||
    ['login-required', 'onboarding', 'logged-out'].includes(authState)
  ) {
    return lifecycle === 'WAITING_FOR_CONFIRMATION'
      ? 'WAITING FOR CONFIRMATION'
      : lifecycle === 'ACCOUNT_MISMATCH'
        ? 'ACCOUNT MISMATCH'
        : 'MANUAL LOGIN REQUIRED';
  }
  if (['FAILED', 'ERROR'].includes(lifecycle)) return 'FAILED';
  if (state === 'active') return 'CHECK REQUIRED';
  return displayValue(lifecycle);
}

function stravaAuthenticationLabel(
  session: Record<string, unknown> | undefined,
) {
  const authState = String(session?.auth_state ?? '').toLowerCase();
  const authStatus = String(session?.strava_auth_status ?? '').toUpperCase();
  if (authState === 'active' || authStatus === 'CONNECTED') return 'CONNECTED';
  if (authState === 'expired' || authStatus === 'EXPIRED') return 'EXPIRED';
  if (['login-required', 'onboarding', 'logged-out'].includes(authState)) {
    return 'LOGIN REQUIRED';
  }
  return displayValue(session?.state, 'UNKNOWN');
}

function readSavedStravaJobId() {
  try {
    return window.localStorage.getItem(STRAVA_ACTIVE_JOB_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveStravaJobId(jobId: string | null) {
  try {
    if (jobId)
      window.localStorage.setItem(STRAVA_ACTIVE_JOB_STORAGE_KEY, jobId);
    else window.localStorage.removeItem(STRAVA_ACTIVE_JOB_STORAGE_KEY);
  } catch {
    // Monitoring continues in memory when browser storage is unavailable.
  }
}

function ParticipantLookup({
  id,
  value,
  participants,
  onChange,
  required = true,
}: {
  id: string;
  value: string;
  participants: AdminParticipant[];
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const selected = participants.find(
    (person) =>
      person.nik?.toLowerCase() === value.trim().toLowerCase() ||
      person.nickname?.toLowerCase() === value.trim().toLowerCase(),
  );
  return (
    <div className="admin-participant-lookup">
      <label htmlFor={id}>PARTICIPANT NIK OR NICKNAME</label>
      <input
        id={id}
        list={`${id}-options`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search NIK or nickname"
        autoComplete="off"
        required={required}
      />
      <datalist id={`${id}-options`}>
        {participants.map((person) => (
          <option
            key={person.id}
            value={person.nik || person.nik_masked}
            label={`${person.nickname || 'UNNAMED'} · ${person.guild || 'NO GUILD'}`}
          />
        ))}
      </datalist>
      {selected && (
        <small className="admin-lookup-result">
          {selected.nik} · {selected.nickname || 'UNNAMED'} ·{' '}
          {selected.guild || 'NO GUILD'} · LV {selected.current_level} ·{' '}
          {selected.status.toUpperCase()}
        </small>
      )}
    </div>
  );
}

function participantNikForInput(
  participants: AdminParticipant[],
  value: string,
) {
  const normalized = value.trim().toLowerCase();
  return (
    participants.find(
      (person) =>
        person.nik?.toLowerCase() === normalized ||
        person.nickname?.toLowerCase() === normalized,
    )?.nik || value.trim()
  );
}

const showLegacyActivityRows = false;

function invalidDateRange(start: string, end: string) {
  return Boolean(start && end && start > end);
}

function jakartaParts(value: string) {
  const [date = '', time = ''] = new Date(value)
    .toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta', hour12: false })
    .split(' ');
  return { date, time: time.slice(0, 5) };
}

function AdminDateTimeFields({
  idPrefix,
  label,
  date,
  time,
  onDateChange,
  onTimeChange,
  required = true,
  showTime = true,
}: {
  idPrefix: string;
  label: string;
  date: string;
  time: string;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
  required?: boolean;
  showTime?: boolean;
}) {
  const [dateDraft, setDateDraft] = useState(localDateLabel(date));

  useEffect(() => {
    setDateDraft(localDateLabel(date));
  }, [date]);

  return (
    <div className="admin-date-fields">
      <span className="admin-field-label">{label}</span>
      <div className={`admin-date-controls ${showTime ? '' : 'date-only'}`}>
        <label htmlFor={`${idPrefix}-date`}>DATE</label>
        <div className="admin-date-entry">
          <input
            id={`${idPrefix}-date`}
            type="text"
            inputMode="numeric"
            placeholder="DD/MM/YYYY"
            value={dateDraft === 'Choose a date' ? '' : dateDraft}
            onChange={(event) => {
              const value = event.target.value;
              setDateDraft(value);
              if (!value.trim()) onDateChange('');
              else {
                const parsed = parseFriendlyDate(value);
                if (parsed) onDateChange(parsed);
              }
            }}
            pattern="\\d{1,2}[/. -]\\d{1,2}[/. -]\\d{4}"
            aria-describedby={`${idPrefix}-hint`}
            required={required}
          />
          <input
            type="date"
            className="admin-native-date-picker"
            lang="id-ID"
            value={date}
            onChange={(event) => onDateChange(event.target.value)}
            aria-label={`${label} calendar picker`}
          />
        </div>
        {showTime && (
          <>
            <label htmlFor={`${idPrefix}-time`}>TIME</label>
            <input
              id={`${idPrefix}-time`}
              type="time"
              value={time}
              onChange={(event) => onTimeChange(event.target.value)}
              aria-describedby={`${idPrefix}-hint`}
              required={required}
            />
          </>
        )}
      </div>
      <small id={`${idPrefix}-hint`} className="admin-field-hint">
        Easy format: {localDateLabel(date)} · 24-hour time
      </small>
    </div>
  );
}

function CharacterManagement({ canWrite }: { canWrite: boolean }) {
  const [active, setActive] = useState<AdminCharacterConfig[]>([]);
  const [draft, setDraft] = useState<AdminCharacterConfig[]>([]);
  const [assets, setAssets] = useState<AdminCharacterAssetOption[]>([]);
  const [activeVersion, setActiveVersion] = useState<number | null>(null);
  const [draftVersion, setDraftVersion] = useState<number | null>(null);
  const [busy, setBusy] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [preview, setPreview] = useState<{ valid: boolean; error: string | null; version: number } | null>(null);
  const previewStates: CharacterAnimationState[] = ['IDLE', 'WALK', 'RUN'];

  const load = useCallback(async () => {
    setBusy('load');
    try {
      const result = await api.adminCharacters();
      setActive(result.data.active);
      setDraft(result.data.draft.length ? result.data.draft : result.data.active);
      setAssets(result.data.assets ?? []);
      setActiveVersion(result.data.active_version);
      setDraftVersion(result.data.draft_version);
      setFeedback(null);
    } catch (reason) {
      setFeedback({ kind: 'error', message: messageOf(reason) });
    } finally {
      setBusy('');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const orderedDraft = filterCharacterEvolutionRows(draft).sort(
    (left, right) => left.min_level - right.min_level || left.sort_order - right.sort_order,
  );

  function update(id: string, field: keyof AdminCharacterConfig, value: string | number | boolean | null) {
    setDraft((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
    setPreview(null);
  }

  async function persistDraft() {
    const result = await api.adminSaveCharacterDraft(draft);
    setActive(result.data.active);
    setDraft(result.data.draft);
    setAssets(result.data.assets ?? assets);
    setActiveVersion(result.data.active_version);
    setDraftVersion(result.data.draft_version);
    return result;
  }

  async function previewDraft() {
    setBusy('preview');
    try {
      if (canWrite) await persistDraft();
      const result = await api.adminPreviewCharacters();
      setPreview({ valid: result.data.valid, error: result.data.error, version: result.data.version });
      setFeedback({
        kind: result.data.valid ? 'success' : 'error',
        message: result.data.valid ? 'Changes are valid and ready to apply.' : result.data.error ?? 'Changes are invalid.',
      });
    } catch (reason) {
      setFeedback({ kind: 'error', message: messageOf(reason) });
    } finally {
      setBusy('');
    }
  }

  async function discardChanges() {
    if (!canWrite) {
      setDraft(active);
      setPreview(null);
      return;
    }
    if (!window.confirm('Discard the current draft and restore the active evolution settings?')) return;
    setBusy('discard');
    try {
      const result = await api.adminSaveCharacterDraft(active);
      setDraft(result.data.draft);
      setAssets(result.data.assets ?? assets);
      setDraftVersion(result.data.draft_version);
      setPreview(null);
      setFeedback({ kind: 'success', message: 'Draft changes discarded.' });
    } catch (reason) {
      setFeedback({ kind: 'error', message: messageOf(reason) });
    } finally {
      setBusy('');
    }
  }

  async function applyDraft() {
    if (!preview?.valid || !window.confirm('Apply these character evolution changes?')) return;
    setBusy('apply');
    try {
      const result = await api.adminApplyCharacters(true);
      setFeedback({ kind: 'success', message: `Evolution v${result.data.version} applied to ${result.data.affected_participants} participant(s).` });
      await load();
    } catch (reason) {
      setFeedback({ kind: 'error', message: messageOf(reason) });
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="admin-character-management" aria-labelledby="character-management-title">
      <div className="admin-section-heading">
        <div>
          <p className="admin-kicker">GAMEPLAY · CHARACTER EVOLUTION</p>
          <h2 id="character-management-title">CHARACTER EVOLUTION</h2>
          <p>Set the name, unlock level, artwork and availability of each character. XP, levels, rewards and participant records stay unchanged.</p>
        </div>
        <div className="admin-character-versions">
          <span>ACTIVE VERSION {activeVersion ?? '—'}</span>
          <span>DRAFT VERSION {draftVersion ?? '—'}</span>
        </div>
      </div>
      {feedback && <Status kind={feedback.kind === 'error' ? 'error' : 'empty'}>{feedback.message}</Status>}
      <div className="admin-character-actions">
        <PixelButton secondary onClick={() => void previewDraft()} disabled={Boolean(busy)}>
          {busy === 'preview' ? 'CHECKING...' : 'PREVIEW CHANGES'}
        </PixelButton>
        <PixelButton secondary onClick={() => void discardChanges()} disabled={!canWrite || Boolean(busy)}>
          {busy === 'discard' ? 'RESETTING...' : 'RESET TO ACTIVE'}
        </PixelButton>
        <PixelButton onClick={() => void applyDraft()} disabled={!canWrite || !preview?.valid || Boolean(busy)}>
          {busy === 'apply' ? 'APPLYING...' : 'APPLY CHANGES'}
        </PixelButton>
      </div>
      {!canWrite && <p className="admin-field-hint">Read-only access. A Character Write permission is required to change evolution settings.</p>}
      <div className="admin-character-list">
        {orderedDraft.map((row, index) => {
          const previewCharacter: CharacterEvolutionData = {
            ...row,
            sprite_asset: row.asset_id ?? row.sprite_asset,
            default_aura:
              row.default_aura_type && row.default_aura_color
                ? { type: row.default_aura_type, color: row.default_aura_color }
                : null,
            secondary_aura:
              row.secondary_aura_type && row.secondary_aura_color
                ? { type: row.secondary_aura_type, color: row.secondary_aura_color }
                : null,
          };
          const nextRow = orderedDraft[index + 1];
          const rangeLabel = nextRow
            ? `Available from level ${row.min_level} to ${Math.max(row.min_level, nextRow.min_level - 1)}`
            : `Available from level ${row.min_level} and above`;
          const selectedAssetId = row.asset_id ?? assets.find((asset) => asset.id === row.sprite_asset)?.id ?? '';
          return (
            <article className="admin-character-card" key={row.id}>
              <div className="admin-character-card-heading">
                <div>
                  <p className="admin-kicker">EVOLUTION {index + 1}</p>
                  <h3>{row.name || `Evolution ${index + 1}`}</h3>
                </div>
                <label className="admin-character-active-toggle">
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    disabled={!canWrite}
                    onChange={(event) => update(row.id, 'enabled', event.target.checked)}
                  />
                  ACTIVE
                </label>
              </div>
              <div className="admin-character-fields">
                <label htmlFor={`character-name-${row.id}`}>
                  EVOLUTION NAME
                  <input
                    id={`character-name-${row.id}`}
                    value={row.name}
                    disabled={!canWrite}
                    onChange={(event) => update(row.id, 'name', event.target.value)}
                  />
                </label>
                <div className="admin-character-range">
                  <label htmlFor={`character-level-${row.id}`}>
                    MINIMUM LEVEL
                    <input
                      id={`character-level-${row.id}`}
                      type="number"
                      min="1"
                      step="1"
                      value={row.min_level}
                      disabled={!canWrite}
                      onChange={(event) => update(row.id, 'min_level', Math.max(1, Number(event.target.value) || 1))}
                    />
                  </label>
                  <div className="admin-character-derived-range" aria-label={`${row.name} level range`}>
                    <span>UNLOCK RANGE</span>
                    <strong>{rangeLabel}</strong>
                    <small>Calculated automatically from the next minimum level.</small>
                  </div>
                </div>
                <label htmlFor={`character-asset-${row.id}`}>
                  CHARACTER ART
                  <select
                    id={`character-asset-${row.id}`}
                    value={selectedAssetId}
                    disabled={!canWrite}
                    onChange={(event) => update(row.id, 'asset_id', event.target.value)}
                  >
                    {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.label}</option>)}
                  </select>
                </label>
              </div>
              <div className="admin-character-preview-group" aria-label={`${row.name} animation previews`}>
                {previewStates.map((state) => (
                  <div className="admin-character-preview" key={state}>
                    <span>{state}</span>
                    <CharacterRenderer
                      character={previewCharacter}
                      animation={state}
                      aura={previewCharacter.default_aura}
                      secondaryAura={previewCharacter.secondary_aura}
                      label={`${row.name} ${state.toLowerCase()} preview`}
                    />
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
      {active.length > 0 && <p className="admin-field-hint">Participants keep their owned characters across configuration versions. Apply only after Preview Changes reports a valid configuration.</p>}
    </section>
  );
}


function AdminConsole({
  session,
  onLogout,
}: {
  session: AdminSessionData;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<Tab>(savedAdminTab);
  const [pendingAdminRequests, setPendingAdminRequests] = useState(0);
  const [pendingLoads, setPendingLoads] = useState(0);
  const [participantNotice, setParticipantNotice] = useState('');
  useEffect(() => {
    const onRequest = (event: Event) => {
      const delta = (event as Event & { detail: number }).detail;
      setPendingAdminRequests((count) => Math.max(0, count + delta));
    };
    window.addEventListener('ora-admin-request', onRequest);
    return () => window.removeEventListener('ora-admin-request', onRequest);
  }, []);
  useEffect(() => {
    try { window.sessionStorage.setItem('ora.admin.active-tab', tab); } catch { /* Storage may be unavailable. */ }
  }, [tab]);
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [participants, setParticipants] = useState<AdminParticipant[]>([]);
  const [participantSubtab, setParticipantSubtab] = useState<
    'participants' | 'strava-verification'
  >('participants');
  const [masterDataSubtab, setMasterDataSubtab] = useState<
    'gameplay' | 'catalog' | 'advanced' | 'seasons'
  >('gameplay');
  const [gameplaySubtab, setGameplaySubtab] = useState<'settings' | 'character-evolution'>('settings');
  const [stravaVerifications, setStravaVerifications] = useState<
    Awaited<ReturnType<typeof api.adminStravaVerifications>>['data']['items']
  >([]);
  const [stravaVerificationTotal, setStravaVerificationTotal] = useState(0);
  const [stravaVerificationQuery, setStravaVerificationQuery] = useState('');
  const [stravaVerificationStatus, setStravaVerificationStatus] = useState('ALL');
  const [stravaVerificationOffset, setStravaVerificationOffset] = useState(0);
  const [stravaVerificationBusy, setStravaVerificationBusy] = useState<string | null>(null);
  const [guilds, setGuilds] = useState<
    Awaited<ReturnType<typeof api.adminGuilds>>['data']['items']
  >([]);
  const [athletes, setAthletes] = useState<
    Awaited<ReturnType<typeof api.adminStravaAthletes>>['data']['items']
  >([]);
  const [stravaHistory, setStravaHistory] = useState<
    Awaited<ReturnType<typeof api.adminStravaActivityHistory>>['data']['items']
  >([]);
  const [stravaAthleteTotal, setStravaAthleteTotal] = useState(0);
  const [stravaAthleteMappedCount, setStravaAthleteMappedCount] = useState(0);
  const [stravaAthleteUnmappedCount, setStravaAthleteUnmappedCount] =
    useState(0);
  const [stravaHistoryTotal, setStravaHistoryTotal] = useState(0);
  const [stravaAthleteQuery, setStravaAthleteQuery] = useState('');
  const [stravaAthleteStatus, setStravaAthleteStatus] = useState('');
  const [stravaAthleteGuild, setStravaAthleteGuild] = useState('');
  const [stravaAthleteLimit, setStravaAthleteLimit] = useState(25);
  const [stravaAthleteOffset, setStravaAthleteOffset] = useState(0);
  const [stravaHistoryQuery, setStravaHistoryQuery] = useState('');
  const [stravaHistoryStatus, setStravaHistoryStatus] = useState('');
  const [stravaHistoryGuild, setStravaHistoryGuild] = useState('');
  const [stravaHistoryFromDate, setStravaHistoryFromDate] = useState('');
  const [stravaHistoryToDate, setStravaHistoryToDate] = useState('');
  const [stravaHistoryLimit, setStravaHistoryLimit] = useState(25);
  const [stravaHistoryOffset, setStravaHistoryOffset] = useState(0);
  const [stravaSubtab, setStravaSubtab] = useState<
    'control' | 'athletes' | 'history'
  >('control');
  const [stravaControl, setStravaControl] = useState<StravaControlData | null>(
    null,
  );
  const [stravaAccount, setStravaAccount] =
    useState<StravaAccountResponse | null>(null);
  const [stravaGoogleEmail, setStravaGoogleEmail] = useState('');
  const [stravaAutoRecovery, setStravaAutoRecovery] = useState(false);
  const [stravaMaxRecoveryAttempts, setStravaMaxRecoveryAttempts] =
    useState('2');
  const [stravaAccountBusy, setStravaAccountBusy] = useState('');
  const [stravaRecoveryHistory, setStravaRecoveryHistory] = useState<
    StravaRecoveryHistoryItem[]
  >([]);
  const [stravaScheduler, setStravaScheduler] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [stravaLookbackDays, setStravaLookbackDays] = useState('2');
  const [stravaJobId, setStravaJobId] = useState<string | null>(
    readSavedStravaJobId,
  );
  const [stravaJob, setStravaJob] = useState<StravaJob | null>(null);
  const [stravaJobCheckPending, setStravaJobCheckPending] = useState(() =>
    Boolean(readSavedStravaJobId()),
  );
  const [stravaSyncBusy, setStravaSyncBusy] = useState(false);
  const [stravaClock, setStravaClock] = useState(() => Date.now());
  const [stravaRetryBusy, setStravaRetryBusy] = useState('');
  const [stravaSchedulerBusy, setStravaSchedulerBusy] = useState(false);
  const [stravaSchedulerEnabled, setStravaSchedulerEnabled] = useState(false);
  const [stravaSchedulerInterval, setStravaSchedulerInterval] = useState('60');
  const [mappingOpen, setMappingOpen] = useState(false);
  const [mappingAthlete, setMappingAthlete] = useState<
    | Awaited<
        ReturnType<typeof api.adminStravaAthletes>
      >['data']['items'][number]
    | null
  >(null);
  const [mappingBusy, setMappingBusy] = useState<string | null>(null);
  const [mappingFeedback, setMappingFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [athleteCreateOpen, setAthleteCreateOpen] = useState(false);
  const [athleteCreateId, setAthleteCreateId] = useState('');
  const [athleteCreateName, setAthleteCreateName] = useState('');
  const [athleteCreateBusy, setAthleteCreateBusy] = useState(false);
  const [athleteCreateFeedback, setAthleteCreateFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [activities, setActivities] = useState<ActivityData[]>([]);
  const [quests, setQuests] = useState<
    Awaited<ReturnType<typeof api.adminQuests>>['data']['items']
  >([]);
  const [titleCatalog, setTitleCatalog] = useState<AdminTitle[]>([]);
  const [questAuraCatalog, setQuestAuraCatalog] = useState<Awaited<ReturnType<typeof api.adminAuras>>['data']['items']>([]);
  const [questAuraLoadError, setQuestAuraLoadError] = useState('');
  const [events, setEvents] = useState<
    Awaited<ReturnType<typeof api.adminEvents>>['data']['items']
  >([]);
  const [masterData, setMasterData] = useState<
    Awaited<ReturnType<typeof api.adminMasterData>>['data'] | null
  >(null);
  const [runFeatureBusy, setRunFeatureBusy] = useState<string | null>(null);
  const [runFeatureFeedback, setRunFeatureFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [audit, setAudit] = useState<
    Array<{
      id: string;
      action: string;
      entity_type: string;
      result: string;
      occurred_at: string;
    }>
  >([]);
  const [adminUsers, setAdminUsers] = useState<
    Awaited<ReturnType<typeof api.adminUsers>>['data']['items']
  >([]);
  const [attendance, setAttendance] = useState<
    Awaited<ReturnType<typeof api.adminAttendance>>['data']['items']
  >([]);
  const [navOpen, setNavOpen] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [manualParticipantId, setManualParticipantId] = useState('');
  const [manualDistance, setManualDistance] = useState('');
  const [manualDuration, setManualDuration] = useState('');
  const [manualActivityDate, setManualActivityDate] =
    useState(todayJakartaDate());
  const [manualActivityOpen, setManualActivityOpen] = useState(false);
  const [manualActivityBusy, setManualActivityBusy] = useState(false);
  const [manualActivityKey, setManualActivityKey] = useState(
    () => newAdminIdempotencyKey('admin-activity'),
  );
  const [activityQuery, setActivityQuery] = useState('');
  const [activityStatus, setActivityStatus] = useState('');
  const [activitySource, setActivitySource] = useState('');
  const [activityOffset, setActivityOffset] = useState(0);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activitySubtab, setActivitySubtab] = useState<'history' | 'queue' | 'ocr'>(
    'history',
  );
  const [activityImports, setActivityImports] = useState<
    Awaited<ReturnType<typeof api.adminActivityImports>>['data']['items']
  >([]);
  const [activityImportQuery, setActivityImportQuery] = useState('');
  const [activityImportStatus, setActivityImportStatus] = useState('');
  const [activityImportStatusCounts, setActivityImportStatusCounts] = useState<
    Record<string, number>
  >({});
  const [ocrImports, setOcrImports] = useState<
    Awaited<ReturnType<typeof api.adminOcrSubmissions>>['data']['items']
  >([]);
  const [ocrSelection, setOcrSelection] = useState<string[]>([]);
  const [ocrApprovalReason, setOcrApprovalReason] = useState('');
  const [activityQueueBusy, setActivityQueueBusy] = useState<string | null>(
    null,
  );
  const [activityQueueFeedback, setActivityQueueFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [csv, setCsv] = useState(
    'nik,nickname,pin,status\nSYNTHETIC-NEW-001,RUNNER2,1234,active',
  );
  const [preview, setPreview] = useState<{
    valid_count: number;
    error_count: number;
    errors: Array<Record<string, unknown>>;
  } | null>(null);
  const [athleteId, setAthleteId] = useState('');
  const [participantId, setParticipantId] = useState('');
  const [questName, setQuestName] = useState('');
  const [questType, setQuestType] = useState('DISTANCE');
  const [questTarget, setQuestTarget] = useState('1');
  const [questUnit, setQuestUnit] = useState('km');
  const [questRewardXp, setQuestRewardXp] = useState('10');
  const [questRewardTitleId, setQuestRewardTitleId] = useState('');
  const [questRewardAuraId, setQuestRewardAuraId] = useState('');
  const [questEditingAura, setQuestEditingAura] = useState<string | null>(null);
  const [questAuraDraft, setQuestAuraDraft] = useState('');
  const [questAuraBusy, setQuestAuraBusy] = useState(false);
  useEffect(() => {
    if (tab !== 'quests' || !session.permissions.includes('aura.read')) return;
    let cancelled = false;
    void (async () => {
      try {
        const items: Awaited<ReturnType<typeof api.adminAuras>>['data']['items'] = [];
        let total = 0;
        do {
          const result = await api.adminAuras({ active: 'ACTIVE', limit: 100, offset: items.length });
          total = result.data.total;
          if (!result.data.items.length) break;
          items.push(...result.data.items);
        } while (items.length < total);
        if (!cancelled) { setQuestAuraCatalog(items); setQuestAuraLoadError(''); }
      } catch {
        if (!cancelled) setQuestAuraLoadError('Unable to load Aura rewards.');
      }
    })();
    return () => { cancelled = true; };
  }, [tab, session.permissions]);
  const [questPeriod, setQuestPeriod] = useState('daily');
  const [questStartDate, setQuestStartDate] = useState('');
  const [questEndDate, setQuestEndDate] = useState('');
  const [questQuery, setQuestQuery] = useState('');
  const [questPeriodFilter, setQuestPeriodFilter] = useState('ALL');
  const [questActiveFilter, setQuestActiveFilter] = useState('ALL');
  const [questArchivedFilter, setQuestArchivedFilter] = useState('UNARCHIVED');
  const [eventName, setEventName] = useState('');
  const [eventStartDate, setEventStartDate] = useState('');
  const [eventStartTime, setEventStartTime] = useState('');
  const [eventEndDate, setEventEndDate] = useState('');
  const [eventEndTime, setEventEndTime] = useState('');
  const [eventRewardXp, setEventRewardXp] = useState('0');
  const [eventQr, setEventQr] = useState<{
    name: string;
    image: string;
  } | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingEventName, setEditingEventName] = useState('');
  const [editingEventStartDate, setEditingEventStartDate] = useState('');
  const [editingEventStartTime, setEditingEventStartTime] = useState('');
  const [editingEventEndDate, setEditingEventEndDate] = useState('');
  const [editingEventEndTime, setEditingEventEndTime] = useState('');
  const [editingEventRewardXp, setEditingEventRewardXp] = useState('0');
  const [newNik, setNewNik] = useState('');
  const [newNickname, setNewNickname] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newGuild, setNewGuild] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('ADMIN');
  const [newLevel, setNewLevel] = useState('');
  const [newLevelName, setNewLevelName] = useState('');
  const [newLevelXp, setNewLevelXp] = useState('');
  const [newConfigKey, setNewConfigKey] = useState('');
  const [newConfigValue, setNewConfigValue] = useState('');
  const [newRewardType, setNewRewardType] = useState('BASE');
  const [newRewardMilestone, setNewRewardMilestone] = useState('0');
  const [newRewardXp, setNewRewardXp] = useState('');
  const [xpParticipantId, setXpParticipantId] = useState('');
  const [xpDirection, setXpDirection] = useState<'ADD' | 'DEDUCT'>('ADD');
  const [xpAmount, setXpAmount] = useState('');
  const [xpReason, setXpReason] = useState('');
  const [xpAdjustmentKey, setXpAdjustmentKey] = useState(
    () => newAdminIdempotencyKey('admin-xp'),
  );
  const [xpPreview, setXpPreview] = useState<{
    previous_xp: number;
    resulting_xp: number;
    resulting_level: number;
  } | null>(null);
  const [participantAction, setParticipantAction] = useState<
    'edit' | 'guild' | 'pin' | null
  >(null);
  const [participantActionTarget, setParticipantActionTarget] =
    useState<AdminParticipant | null>(null);
  const [participantEditNickname, setParticipantEditNickname] = useState('');
  const [participantGuildId, setParticipantGuildId] = useState('');
  const [participantNewPin, setParticipantNewPin] = useState('');
  const [participantActionBusy, setParticipantActionBusy] = useState(false);
  const [participantMutationBusy, setParticipantMutationBusy] = useState<
    string | null
  >(null);
  const [participantActionFeedback, setParticipantActionFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const canWrite = session.permissions.includes('participants.write');
  const canMap = session.permissions.includes('mapping.write');
  const canManageAdmins = session.permissions.includes('admin.users.read');
  const stravaCurrentSession = stravaAccount?.session ?? stravaControl?.session;
  const stravaCurrentSessionLabel = stravaSessionLabel(stravaCurrentSession);
  const stravaLoginRequired = [
    'EXPIRED',
    'MANUAL LOGIN REQUIRED',
    'WAITING FOR CONFIRMATION',
    'ACCOUNT MISMATCH',
    'FAILED',
  ].includes(stravaCurrentSessionLabel);
  const stravaJobActive =
    Boolean(stravaJob && !isTerminalStravaJob(stravaJob.status)) ||
    (stravaJobCheckPending && stravaCurrentSessionLabel !== 'CONNECTED');
  const stravaCanConfirm =
    session.permissions.includes('strava.sync') &&
    stravaCurrentSessionLabel === 'WAITING FOR CONFIRMATION' &&
    Boolean(stravaCurrentSession?.observed_athlete_id);
  const load = useCallback(async () => {
    setPendingLoads((count) => count + 1);
    setError('');
    // Strava control is optional in local UAT; it must not block core admin data.
    const stravaAccountRequest = api.adminStravaControlAccount().catch(() => ({
      data: {
        account: {} as StravaAccountResponse['account'],
        session: {},
      },
      meta: { request_id: 'strava-not-configured' },
    }));
    const stravaRecoveryRequest = api
      .adminStravaControlRecoveryHistory()
      .catch(() => ({
        data: { items: [] },
        meta: { request_id: 'strava-not-configured' },
      }));
    try {
      const [
        dash,
        people,
        verificationRows,
        athleteRows,
        historyRows,
        controlRows,
        accountRow,
        recoveryRows,
        schedulerRow,
        guildRows,
        rows,
        importRows,
        questRows,
        titleRows,
        eventRows,
        masterRows,
        logs,
        users,
        attendanceRows,
      ] = await Promise.all([
        api.adminDashboard(reportStartDate, reportEndDate),
        api.adminParticipants(query, statusFilter),
        api.adminStravaVerifications(
          stravaVerificationStatus,
          stravaVerificationQuery,
          50,
          stravaVerificationOffset,
        ),
        api.adminStravaAthletes(
          stravaAthleteQuery,
          stravaAthleteStatus,
          stravaAthleteGuild,
          stravaAthleteLimit,
          stravaAthleteOffset,
        ),
        api.adminStravaActivityHistory(
          stravaHistoryQuery,
          stravaHistoryStatus,
          stravaHistoryGuild,
          stravaHistoryFromDate,
          stravaHistoryToDate,
          stravaHistoryLimit,
          stravaHistoryOffset,
        ),
        api.adminStravaControlStatus(),
        stravaAccountRequest,
        stravaRecoveryRequest,
        api.adminStravaControlScheduler(),
        api.adminGuilds(),
        api.adminActivities(
          reportStartDate,
          reportEndDate,
          activityQuery,
          activityStatus,
          activityOffset,
          activitySource,
        ),
        api.adminActivityImports(activityImportQuery, activityImportStatus),
        api.adminQuests(
          questQuery,
          questPeriodFilter,
          questActiveFilter,
          questArchivedFilter,
        ),
        api.adminTitles(),
        api.adminEvents(),
        api.adminMasterData(),
        api.adminAudit(),
        canManageAdmins
          ? api.adminUsers()
          : Promise.resolve({ data: { items: [] as never[] } }),
        api.adminAttendance(),
      ]);
      setDashboard(dash.data);
      setParticipants(people.data.items);
      setStravaVerifications(verificationRows.data.items);
      setStravaVerificationTotal(verificationRows.data.total);
      setGuilds(guildRows.data.items);
      setAthletes(athleteRows.data.items);
      setStravaAthleteTotal(athleteRows.data.total);
      setStravaAthleteMappedCount(athleteRows.data.mapped_count);
      setStravaAthleteUnmappedCount(athleteRows.data.unmapped_count);
      setStravaHistory(historyRows.data.items);
      setStravaHistoryTotal(historyRows.data.total);
      setStravaControl(controlRows.data as StravaControlData);
      setStravaAccount(accountRow.data);
      setStravaGoogleEmail(accountRow.data.account.target_google_email ?? '');
      setStravaAutoRecovery(
        Boolean(accountRow.data.account.auto_recovery_enabled),
      );
      setStravaMaxRecoveryAttempts(
        String(accountRow.data.account.max_recovery_attempts ?? 2),
      );
      setStravaRecoveryHistory(recoveryRows.data.items);
      const activeJob = (controlRows.data as StravaControlData).active_job;
      if (activeJob?.job_id && !isTerminalStravaJob(activeJob.status)) {
        setStravaJob(activeJob);
        setStravaJobId(activeJob.job_id);
        saveStravaJobId(activeJob.job_id);
      }
      setStravaScheduler(schedulerRow.data);
      if (typeof schedulerRow.data.enabled === 'boolean') {
        setStravaSchedulerEnabled(schedulerRow.data.enabled);
      }
      if (schedulerRow.data.interval_minutes !== undefined) {
        setStravaSchedulerInterval(String(schedulerRow.data.interval_minutes));
      }
      setActivities(rows.data.items);
      setActivityTotal(rows.data.total);
      setActivityImports(importRows.data.items);
      setActivityImportStatusCounts(importRows.data.status_counts ?? {});
      void api
        .adminOcrSubmissions()
        .then((ocrRows) => setOcrImports(ocrRows.data.items))
        .catch(() => undefined);
      setQuests(questRows.data.items);
      setTitleCatalog(titleRows.data.items);
      setEvents(eventRows.data.items);
      setMasterData(masterRows.data);
      setAudit(logs.data.items);
      setAdminUsers(users.data.items);
      setAttendance(attendanceRows.data.items);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setPendingLoads((count) => Math.max(0, count - 1));
    }
  }, [
    canManageAdmins,
    activityOffset,
    activityQuery,
    activityStatus,
    activitySource,
    activityImportQuery,
    activityImportStatus,
    query,
    questActiveFilter,
    questArchivedFilter,
    questPeriodFilter,
    questQuery,
    reportEndDate,
    reportStartDate,
    statusFilter,
    stravaVerificationOffset,
    stravaVerificationQuery,
    stravaVerificationStatus,
    stravaAthleteGuild,
    stravaAthleteLimit,
    stravaAthleteOffset,
    stravaAthleteQuery,
    stravaAthleteStatus,
    stravaHistoryFromDate,
    stravaHistoryGuild,
    stravaHistoryLimit,
    stravaHistoryOffset,
    stravaHistoryQuery,
    stravaHistoryStatus,
    stravaHistoryToDate,
  ]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!stravaJobId) return;
    let disposed = false;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const statusResponse =
          await api.adminStravaControlJobStatus(stravaJobId);
        if (disposed) return;
        const nextJob = statusResponse.data as StravaJob;
        if (isTerminalStravaJob(nextJob.status)) {
          let completedJob = nextJob;
          if (String(nextJob.status).toUpperCase() === 'COMPLETED') {
            try {
              const resultResponse =
                await api.adminStravaControlJobResult(stravaJobId);
              completedJob = {
                ...nextJob,
                result: resultResponse.data as StravaJob['result'],
              };
            } catch (reason) {
              setError(
                `Sync completed, but its summary could not be loaded: ${messageOf(reason)}`,
              );
            }
          }
          if (disposed) return;
          setStravaJob(completedJob);
          setStravaSyncBusy(false);
          setStravaJobCheckPending(false);
          saveStravaJobId(null);
          setStravaJobId(null);
          void load();
          return;
        }
        setStravaJob(nextJob);
        setStravaSyncBusy(true);
        timer = window.setTimeout(() => void poll(), 1500);
      } catch (reason) {
        if (disposed) return;
        if (stravaCurrentSessionLabel === 'CONNECTED') {
          setStravaJobCheckPending(false);
          setStravaSyncBusy(false);
          saveStravaJobId(null);
          setStravaJobId(null);
          return;
        }
        setError(`Unable to refresh Strava sync status: ${messageOf(reason)}`);
        timer = window.setTimeout(() => void poll(), 3000);
      }
    };
    void poll();
    return () => {
      disposed = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [load, stravaCurrentSessionLabel, stravaJobId]);
  useEffect(() => {
    if (!stravaJobId && !stravaJob?.started_at) return;
    const timer = window.setInterval(() => setStravaClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [stravaJob?.started_at, stravaJobId]);
  async function previewImport() {
    try {
      setPreview((await api.adminPreviewImport('participants.csv', csv)).data);
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function commitImport() {
    try {
      await api.adminCommitImport('participants.csv', csv);
      setPreview(null);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function refreshStravaMappingViews() {
    const [athleteRows, historyRows] = await Promise.all([
      api.adminStravaAthletes(
        stravaAthleteQuery,
        stravaAthleteStatus,
        stravaAthleteGuild,
        stravaAthleteLimit,
        stravaAthleteOffset,
      ),
      api.adminStravaActivityHistory(
        stravaHistoryQuery,
        stravaHistoryStatus,
        stravaHistoryGuild,
        stravaHistoryFromDate,
        stravaHistoryToDate,
        stravaHistoryLimit,
        stravaHistoryOffset,
      ),
    ]);
    setAthletes(athleteRows.data.items);
    setStravaAthleteTotal(athleteRows.data.total);
    setStravaAthleteMappedCount(athleteRows.data.mapped_count);
    setStravaAthleteUnmappedCount(athleteRows.data.unmapped_count);
    setStravaHistory(historyRows.data.items);
    setStravaHistoryTotal(historyRows.data.total);
  }
  async function createStravaAthlete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (athleteCreateBusy) return;
    setAthleteCreateBusy(true);
    setAthleteCreateFeedback(null);
    try {
      const response = await api.adminCreateStravaAthlete({
        athlete_id: athleteCreateId.trim(),
        athlete_name: athleteCreateName.trim(),
      });
      setAthleteCreateFeedback({
        kind: 'success',
        message: `Athlete ${response.data.athlete_id} registered from ${response.data.source}.`,
      });
      setAthleteCreateId('');
      setAthleteCreateName('');
      setAthleteCreateOpen(false);
      setStravaAthleteOffset(0);
      await refreshStravaMappingViews();
    } catch (reason) {
      setAthleteCreateFeedback({ kind: 'error', message: messageOf(reason) });
    } finally {
      setAthleteCreateBusy(false);
    }
  }
  async function saveMapping(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mappingBusy || !mappingAthlete) return;
    const normalizedParticipant = participantId.trim().toLowerCase();
    const selectedParticipant = participants.find(
      (person) =>
        person.nik?.toLowerCase() === normalizedParticipant ||
        person.nickname?.toLowerCase() === normalizedParticipant,
    );
    if (!selectedParticipant) {
      setMappingFeedback({
        kind: 'error',
        message: 'Select a participant by NIK or nickname.',
      });
      return;
    }
    const changing = Boolean(
      mappingAthlete.mapped && mappingAthlete.mapping_id,
    );
    if (
      changing &&
      selectedParticipant.participant_id ===
        mappingAthlete.participant?.participant_id
    ) {
      setMappingFeedback({
        kind: 'success',
        message: 'This athlete is already mapped to that participant.',
      });
      return;
    }
    if (
      changing &&
      !window.confirm(
        'Change this athlete mapping? Pending activities will be recovered for the new participant.',
      )
    ) {
      return;
    }
    const busyKey = mappingAthlete.athlete_id;
    setMappingBusy(busyKey);
    setMappingFeedback(null);
    setError('');
    try {
      const response = changing
        ? await api.adminUpdateMapping(mappingAthlete.mapping_id!, {
            participant_id: selectedParticipant.participant_id,
          })
        : await api.adminMapAthlete({
            athlete_id: mappingAthlete.athlete_id || athleteId,
            participant_id: selectedParticipant.participant_id,
            participant_nik: selectedParticipant.nik,
            idempotency_key: newAdminIdempotencyKey('admin-map'),
            confirmed: true,
          });
      const processed = response.data.processed ?? 0;
      const failed = response.data.failed ?? 0;
      const action = changing ? 'updated' : 'saved';
      const recovery =
        failed > 0
          ? `Recovery failed for ${failed} pending activit${failed === 1 ? 'y' : 'ies'}; review and retry.`
          : `Recovery completed: ${processed} pending activit${processed === 1 ? 'y' : 'ies'} processed.`;
      const message =
        response.data.status === 'ALREADY_MAPPED'
          ? 'Athlete already mapped; no change was made.'
          : `Mapping ${action}. ${recovery}`;
      setMappingFeedback({
        kind: failed > 0 ? 'error' : 'success',
        message,
      });
      setAthleteId('');
      setParticipantId('');
      setMappingAthlete(null);
      setMappingOpen(false);
      try {
        await refreshStravaMappingViews();
      } catch (refreshReason) {
        setMappingFeedback({
          kind: 'error',
          message: `${message} List refresh failed: ${messageOf(refreshReason)}`,
        });
      }
    } catch (reason) {
      setMappingFeedback({ kind: 'error', message: messageOf(reason) });
    } finally {
      setMappingBusy(null);
    }
  }
  async function syncStravaNow() {
    if (stravaJobActive || stravaLoginRequired) return;
    setStravaSyncBusy(true);
    setError('');
    let accepted = false;
    try {
      const response = await api.adminStravaControlSync(
        Number(stravaLookbackDays),
      );
      const job = response.data as StravaJob;
      if (!job.job_id) {
        throw new Error('STRAVA_SYNC did not return a job identifier.');
      }
      accepted = true;
      setStravaJob(job);
      setStravaJobId(job.job_id);
      saveStravaJobId(job.job_id);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      if (!accepted) setStravaSyncBusy(false);
    }
  }
  async function retryStrava(mode: 'pending' | 'unmapped') {
    setStravaRetryBusy(mode);
    setError('');
    try {
      await api.adminStravaControlRetry(mode);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setStravaRetryBusy('');
    }
  }
  async function updateStravaScheduler() {
    setStravaSchedulerBusy(true);
    setError('');
    try {
      await api.adminStravaControlUpdateScheduler({
        enabled: stravaSchedulerEnabled,
        interval_minutes: Number(stravaSchedulerInterval),
        timezone: 'Asia/Jakarta',
        date_scope: 'TODAY_ONLY',
        config_version:
          typeof stravaScheduler?.config_version === 'number'
            ? stravaScheduler.config_version
            : undefined,
      });
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setStravaSchedulerBusy(false);
    }
  }
  function applyStravaAccount(data: StravaAccountPayload) {
    const next =
      data && typeof data === 'object' && 'account' in data && 'session' in data
        ? (data as StravaAccountResponse)
        : {
            account: stravaAccount?.account ?? {},
            session: data as Record<string, unknown>,
          };
    setStravaAccount(next);
    setStravaControl((current) =>
      current ? { ...current, session: next.session } : current,
    );
    setStravaGoogleEmail(next.account.target_google_email ?? '');
    setStravaAutoRecovery(Boolean(next.account.auto_recovery_enabled));
    setStravaMaxRecoveryAttempts(
      String(next.account.max_recovery_attempts ?? 2),
    );
  }
  async function saveStravaAccountSettings() {
    setStravaAccountBusy('save');
    setError('');
    try {
      const response = await api.adminStravaControlUpdateAccount({
        target_google_email: stravaGoogleEmail.trim(),
        auto_recovery_enabled: stravaAutoRecovery,
        max_recovery_attempts: Number(stravaMaxRecoveryAttempts),
        config_version:
          typeof stravaAccount?.account.config_version === 'number'
            ? stravaAccount.account.config_version
            : undefined,
      });
      applyStravaAccount(response.data as StravaAccountPayload);
      const history = await api.adminStravaControlRecoveryHistory();
      setStravaRecoveryHistory(history.data.items);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setStravaAccountBusy('');
    }
  }
  async function checkStravaSession() {
    setStravaAccountBusy('check');
    setError('');
    try {
      applyStravaAccount((await api.adminStravaControlCheckSession()).data);
      const history = await api.adminStravaControlRecoveryHistory();
      setStravaRecoveryHistory(history.data.items);
    } catch (reason) {
      setError(`Session check failed: ${messageOf(reason)}`);
    } finally {
      setStravaAccountBusy('');
    }
  }
  async function reconnectStravaSession() {
    setStravaAccountBusy('reconnect');
    setError('');
    try {
      applyStravaAccount((await api.adminStravaControlReconnect()).data);
      const history = await api.adminStravaControlRecoveryHistory();
      setStravaRecoveryHistory(history.data.items);
    } catch (reason) {
      setError(`Re-login failed: ${messageOf(reason)}`);
    } finally {
      setStravaAccountBusy('');
    }
  }
  async function confirmStravaAccount() {
    setStravaAccountBusy('confirm');
    setError('');
    try {
      applyStravaAccount((await api.adminStravaControlConfirmAccount()).data);
      await load();
    } catch (reason) {
      setError(`Account confirmation failed: ${messageOf(reason)}`);
    } finally {
      setStravaAccountBusy('');
    }
  }
  async function createParticipant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await api.adminCreateParticipant({
        nik: newNik,
        nickname: newNickname,
        pin: newPin,
      });
      if (newGuild)
        await api.adminUpdateParticipant(result.data.participant.id, {
          guild_id: newGuild,
        });
      setNewNik('');
      setNewNickname('');
      setNewPin('');
      setNewGuild('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function createGuild(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.adminCreateGuild({ name: newGuild });
      setNewGuild('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.adminCreateUser({
        username: newAdminUsername,
        temporary_password: newAdminPassword,
        role: newAdminRole,
      });
      setNewAdminUsername('');
      setNewAdminPassword('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function updateAdmin(
    id: string,
    payload: { role?: string; active?: boolean; password?: string },
  ) {
    try {
      await api.adminUpdateUser(id, payload);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function createLevel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.adminCreateLevel({
        level: Number(newLevel),
        name: newLevelName,
        required_total_xp: Number(newLevelXp),
      });
      setNewLevel('');
      setNewLevelName('');
      setNewLevelXp('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function createConfiguration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.adminCreateConfiguration({
        key: newConfigKey,
        value: newConfigValue,
      });
      setNewConfigKey('');
      setNewConfigValue('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function toggleRunFeature(feature: (typeof RUN_FEATURES)[number]) {
    const current = masterData?.configurations.find(
      (item) => item.key === feature.key,
    );
    const enabled = configurationEnabled(
      current?.value,
      feature.defaultEnabled,
    );
    setRunFeatureBusy(feature.key);
    setRunFeatureFeedback(null);
    try {
      await api.adminCreateConfiguration({
        key: feature.key,
        value: String(!enabled),
        data_type: 'boolean',
        description: feature.description,
      });
      await load();
      setRunFeatureFeedback({
        kind: 'success',
        message: `${feature.name} is now ${!enabled ? 'active' : 'inactive'}.`,
      });
    } catch (reason) {
      setRunFeatureFeedback({ kind: 'error', message: messageOf(reason) });
    } finally {
      setRunFeatureBusy(null);
    }
  }
  async function createAttendanceReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await api.adminCreateAttendanceReward({
        reward_type: newRewardType,
        milestone: Number(newRewardMilestone),
        xp_delta: Number(newRewardXp),
      });
      setNewRewardXp('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function previewXpAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(xpAmount);
    if (!Number.isInteger(amount) || amount <= 0 || !xpReason.trim()) {
      setError('Enter a positive whole XP amount and a reason.');
      return;
    }
    try {
      setXpPreview(
        (
          await api.adminPreviewXpAdjustment({
            participant_nik: participantNikForInput(
              participants,
              xpParticipantId,
            ),
            direction: xpDirection,
            amount,
            reason: xpReason,
          })
        ).data,
      );
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function commitXpAdjustment() {
    if (!xpPreview || !window.confirm('Apply this XP adjustment?')) return;
    try {
      await api.adminCommitXpAdjustment({
        participant_nik: participantNikForInput(participants, xpParticipantId),
        direction: xpDirection,
        amount: Number(xpAmount),
        reason: xpReason,
        idempotency_key: xpAdjustmentKey,
      });
      setXpPreview(null);
      setXpParticipantId('');
      setXpAmount('');
      setXpReason('');
      setXpAdjustmentKey(newAdminIdempotencyKey('admin-xp'));
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function toggleGuild(guild: (typeof guilds)[number]) {
    try {
      await api.adminUpdateGuild(guild.id, {
        status: guild.status.toLowerCase() === 'active' ? 'inactive' : 'active',
      });
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function removeGuild(guild: (typeof guilds)[number]) {
    if (!window.confirm(`Delete ${guild.display_name || guild.name}?`)) return;
    try {
      await api.adminDeleteGuild(guild.id);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function createQuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalidDateRange(questStartDate, questEndDate)) {
      setError('Quest end date must be on or after the start date.');
      return;
    }
    try {
      await api.adminCreateQuest({
        name: questName,
        quest_type: questType,
        target_value: Number(questTarget),
        unit: questUnit,
        reward_xp: Number(questRewardXp),
        reward_title_id: questRewardTitleId || null,
        reward_aura_id: questRewardAuraId || null,
        period_type: questPeriod,
        starts_at: jakartaIso(questStartDate, '00:00'),
        ends_at: jakartaIso(questEndDate, '23:59', true),
      });
      setQuestName('');
      setQuestStartDate('');
      setQuestEndDate('');
      setQuestRewardTitleId('');
      setQuestRewardAuraId('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function saveQuestAura(questId: string) {
    if (questAuraBusy) return;
    setQuestAuraBusy(true);
    setError('');
    try {
      await api.adminUpdateQuest(questId, { reward_aura_id: questAuraDraft || null });
      setQuestEditingAura(null);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setQuestAuraBusy(false);
    }
  }
  async function createEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = jakartaIso(eventStartDate, eventStartTime);
    const end = jakartaIso(eventEndDate, eventEndTime, true);
    if (!start || !end || new Date(end) < new Date(start)) {
      setError('Event end date/time must be on or after the start date/time.');
      return;
    }
    try {
      const result = await api.adminCreateEvent({
        name: eventName,
        starts_at: start,
        ends_at: end,
        count_for_streak: true,
        base_reward_xp: Number(eventRewardXp),
      });
      setEventName('');
      setEventStartDate('');
      setEventStartTime('');
      setEventEndDate('');
      setEventEndTime('');
      setEventRewardXp('0');
      setEventQr({ name: eventName, image: result.data.qr_image });
      setError('Event created. QR preview is ready.');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function updateEvent(
    item: (typeof events)[number],
    regenerateQr = false,
  ) {
    if (
      regenerateQr &&
      !window.confirm('Regenerate this QR? The previous QR will stop working.')
    )
      return;
    try {
      const result = await api.adminUpdateEvent(item.id, {
        status: item.status === 'completed' ? 'scheduled' : 'completed',
        regenerate_qr: regenerateQr,
      });
      if (result.data.qr_image) {
        setEventQr({ name: item.name, image: result.data.qr_image });
      }
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function toggleDirectoryMapping(mappingId: string, active: boolean) {
    if (mappingBusy) return;
    if (
      active &&
      !window.confirm(
        'Unmap this athlete? Existing activity and XP history will remain unchanged.',
      )
    ) {
      return;
    }
    setMappingBusy(mappingId);
    setMappingFeedback(null);
    setError('');
    try {
      const response = await api.adminUpdateMapping(mappingId, {
        active: !active,
      });
      const failed = response.data.failed ?? 0;
      const processed = response.data.processed ?? 0;
      const message = active
        ? 'Mapping removed. Existing activity and XP history remain unchanged.'
        : failed > 0
          ? `Mapping reactivated, but recovery failed for ${failed} pending activit${failed === 1 ? 'y' : 'ies'}; review and retry.`
          : `Mapping reactivated. Recovery completed: ${processed} pending activit${processed === 1 ? 'y' : 'ies'} processed.`;
      setMappingFeedback({
        kind: failed > 0 ? 'error' : 'success',
        message,
      });
      try {
        await refreshStravaMappingViews();
      } catch (refreshReason) {
        setMappingFeedback({
          kind: 'error',
          message: `${message} List refresh failed: ${messageOf(refreshReason)}`,
        });
      }
    } catch (reason) {
      setMappingFeedback({ kind: 'error', message: messageOf(reason) });
    } finally {
      setMappingBusy(null);
    }
  }
  async function invalidateActivity(activity: ActivityData) {
    const reason = window.prompt('Reason for activity correction:');
    if (!reason) return;
    try {
      await api.adminUpdateActivity(activity.id, 'invalid', reason);
      await load();
    } catch (error) {
      setError(messageOf(error));
    }
  }
  async function createManualActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const distance = Number(manualDistance);
    const duration = Number(manualDuration);
    if (
      !manualActivityDate ||
      !Number.isFinite(distance) ||
      distance <= 0 ||
      !Number.isFinite(duration) ||
      duration <= 0
    ) {
      setError(
        'Choose a date and enter positive distance and duration values.',
      );
      return;
    }
    setManualActivityBusy(true);
    try {
      await api.adminCreateActivity({
        participant_nik: participantNikForInput(
          participants,
          manualParticipantId,
        ),
        activity_date: manualActivityDate,
        duration_minutes: duration,
        distance_km: distance,
        idempotency_key: manualActivityKey,
      });
      setManualParticipantId('');
      setManualDistance('');
      setManualDuration('');
      setManualActivityDate(todayJakartaDate());
      setManualActivityKey(newAdminIdempotencyKey('admin-activity'));
      setManualActivityOpen(false);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setManualActivityBusy(false);
    }
  }
  async function retryActivityImport(id: string) {
    if (activityQueueBusy) return;
    setActivityQueueBusy(id);
    setActivityQueueFeedback(null);
    try {
      await api.adminRetryActivityImport(id);
      setActivityQueueFeedback({
        kind: 'success',
        message: 'Activity import returned to the automatic queue.',
      });
      await load();
    } catch (reason) {
      setActivityQueueFeedback({ kind: 'error', message: messageOf(reason) });
    } finally {
      setActivityQueueBusy(null);
    }
  }
  async function approveOcr(id: string) {
    if (!session.permissions.includes('activities.write')) return;
    try {
      await api.adminOcrApprove(id, ocrApprovalReason);
      setOcrApprovalReason('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function bulkApproveOcr() {
    if (!session.permissions.includes('activities.write') || ocrSelection.length === 0) return;
    if (!window.confirm(`Approve ${ocrSelection.length} OCR submission(s)?`)) return;
    try {
      await api.adminOcrBulkApprove(ocrSelection, ocrApprovalReason);
      setOcrSelection([]);
      setOcrApprovalReason('');
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function rejectOcr(id: string) {
    const reason = window.prompt('Reject reason (required):', '')?.trim() || '';
    if (reason.length < 3) return;
    try {
      await api.adminOcrReject(id, reason);
      await load();
    } catch (errorReason) {
      setError(messageOf(errorReason));
    }
  }
  async function toggleQuest(quest: (typeof quests)[number]) {
    try {
      await api.adminUpdateQuest(quest.id, { active: !quest.active });
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function duplicateQuest(quest: (typeof quests)[number]) {
    try {
      await api.adminDuplicateQuest(quest.id);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  async function deleteQuest(quest: (typeof quests)[number]) {
    if (!window.confirm(`Delete or archive ${quest.name}?`)) return;
    try {
      await api.adminDeleteQuest(quest.id);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  function beginEditEvent(item: (typeof events)[number]) {
    const start = jakartaParts(item.starts_at);
    const end = jakartaParts(item.ends_at);
    setEditingEventId(item.id);
    setEditingEventName(item.name);
    setEditingEventStartDate(start.date);
    setEditingEventStartTime(start.time);
    setEditingEventEndDate(end.date);
    setEditingEventEndTime(end.time);
    setEditingEventRewardXp(String(item.base_reward_xp));
  }
  async function saveEventEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingEventId) return;
    const start = jakartaIso(editingEventStartDate, editingEventStartTime);
    const end = jakartaIso(editingEventEndDate, editingEventEndTime, true);
    if (!start || !end || new Date(end) < new Date(start)) {
      setError('Event end date/time must be on or after the start date/time.');
      return;
    }
    try {
      await api.adminUpdateEvent(editingEventId, {
        name: editingEventName,
        starts_at: start,
        ends_at: end,
        base_reward_xp: Number(editingEventRewardXp),
      });
      setEditingEventId(null);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }
  function downloadQrPng() {
    if (!eventQr) return;
    const image = new window.Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d')?.drawImage(image, 0, 0);
      const link = document.createElement('a');
      link.download = `${eventQr.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-qr.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    image.src = eventQr.image;
  }
  async function changeParticipantStatus(
    participantId: string,
    status: 'active' | 'inactive' | 'suspended',
  ) {
    if (participantMutationBusy) return;
    setParticipantMutationBusy(participantId);
    setError('');
    try {
      await api.adminUpdateParticipant(participantId, { status });
      await load();
      setError(`Participant status updated to ${status.toUpperCase()}.`);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setParticipantMutationBusy(null);
    }
  }
  function openParticipantAction(
    person: AdminParticipant,
    action: 'edit' | 'guild' | 'pin',
  ) {
    setParticipantActionTarget(person);
    setParticipantAction(action);
    setParticipantEditNickname(person.nickname || '');
    setParticipantGuildId(person.guild_id || '');
    setParticipantNewPin('');
    setParticipantActionFeedback(null);
    setParticipantNotice('');
  }
  async function saveParticipantAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!participantActionTarget || !participantAction || participantActionBusy)
      return;
    setParticipantActionBusy(true);
    setParticipantActionFeedback(null);
    try {
      let notice: string;
      if (participantAction === 'pin') {
        const result = await api.adminResetParticipantPin(
          participantActionTarget.participant_id,
          participantNewPin,
        );
        notice = `PIN reset berhasil. ${result.data.sessions_revoked} sesi lama dicabut.`;
      } else {
        const result = await api.adminUpdateParticipant(
          participantActionTarget.participant_id,
          participantAction === 'edit'
            ? { nickname: participantEditNickname }
            : participantGuildId
              ? { guild_id: participantGuildId }
              : { clear_guild: true },
        );
        notice =
            participantAction === 'guild'
              ? `Guild updated for ${result.data.participant.nickname || result.data.participant.nik_masked}.`
              : 'Participant profile updated.';
      }
      await load();
      setParticipantAction(null);
      setParticipantActionTarget(null);
      setParticipantNewPin('');
      setParticipantNotice(notice);
    } catch (reason) {
      setParticipantActionFeedback({
        kind: 'error',
        message: messageOf(reason),
      });
    } finally {
      setParticipantActionBusy(false);
    }
  }
  async function archiveParticipant(person: AdminParticipant) {
    if (
      !window.confirm(
        `Archive ${person.nickname || person.nik_masked}? Activity, XP, quest, reward, mapping, and attendance history remain protected.`,
      )
    ) {
      return;
    }
    if (participantMutationBusy) return;
    setParticipantMutationBusy(`archive:${person.participant_id}`);
    setError('');
    try {
      await api.adminArchiveParticipant(person.participant_id);
      await load();
      setError('Participant archived. Historical records were preserved.');
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setParticipantMutationBusy(null);
    }
  }
  async function deleteParticipantPermanently(person: AdminParticipant) {
    if (participantMutationBusy) return;
    const label = person.nickname || person.nik_masked;
    if (
      !window.confirm(
        `PERMANENTLY DELETE ${label}? This removes activity history, import queue, XP, rewards, streaks, attendance, Strava binding, wardrobe ownership, credentials, and participant sessions. This cannot be undone.`,
      )
    ) {
      return;
    }
    setParticipantMutationBusy(`delete:${person.participant_id}`);
    setError('');
    try {
      const result = await api.adminDeleteParticipant(person.participant_id);
      await load();
      const deletedTables = Object.entries(result.data.deleted_counts)
        .filter(([, count]) => count > 0)
        .map(([table, count]) => `${table}: ${count}`)
        .join(', ');
      setParticipantNotice(
        `Participant permanently deleted. ${deletedTables || 'No related rows found.'}`,
      );
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setParticipantMutationBusy(null);
    }
  }
  async function verifyStravaAccount(
    item: (typeof stravaVerifications)[number],
  ) {
    if (stravaVerificationBusy) return;
    const currentBinding = stravaVerifications.some(
      (candidate) =>
        candidate.participant_id === item.participant_id &&
        candidate.status === 'VERIFIED' &&
        candidate.id !== item.id,
    );
    if (
      currentBinding &&
      !window.confirm(
        'Participant already has a verified Strava account. Change the binding to this request?',
      )
    ) {
      return;
    }
    setStravaVerificationBusy(item.id);
    setError('');
    try {
      await api.adminVerifyStravaVerification(item.id, currentBinding);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setStravaVerificationBusy(null);
    }
  }
  async function rejectStravaAccount(
    item: (typeof stravaVerifications)[number],
  ) {
    if (stravaVerificationBusy) return;
    const reason = window.prompt('Reason for rejection:');
    if (!reason?.trim()) return;
    setStravaVerificationBusy(item.id);
    setError('');
    try {
      await api.adminRejectStravaVerification(item.id, reason.trim());
      await load();
    } catch (reasonValue) {
      setError(messageOf(reasonValue));
    } finally {
      setStravaVerificationBusy(null);
    }
  }
  async function revokeStravaAccount(
    item: (typeof stravaVerifications)[number],
  ) {
    if (stravaVerificationBusy || !window.confirm('Revoke this verified Strava binding?')) return;
    setStravaVerificationBusy(item.id);
    setError('');
    try {
      await api.adminRevokeStravaVerification(item.id);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setStravaVerificationBusy(null);
    }
  }
  async function unbindStravaAccount(
    item: (typeof stravaVerifications)[number],
  ) {
    if (
      session.role !== 'SUPER_ADMIN' ||
      stravaVerificationBusy ||
      !window.confirm(
        'UNBIND this Strava account from the participant? Future imports will stop until a new binding is verified.',
      )
    ) {
      return;
    }
    setStravaVerificationBusy(item.id);
    setError('');
    try {
      await api.adminUnbindStravaVerification(item.id);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setStravaVerificationBusy(null);
    }
  }
  const tabs: Array<[Tab, string]> = [
    ['dashboard', 'DASHBOARD'],
    ['participants', 'PARTICIPANTS'],
    ['guilds', 'GUILD MANAGEMENT'],
    ['import', 'BULK IMPORT'],
    ['mapping', 'STRAVA INTEGRATION'],
    ['activities', 'ACTIVITIES'],
    ['quests', 'QUESTS'],
    ['events', 'EVENTS / QR'],
    ['reports', 'REPORTS'],
    ['master-data', 'MASTER DATA'],
    ['aura-management', 'AURA MANAGEMENT'],
    ['title-management', 'TITLE MASTER'],
    ['admin-users', 'ADMIN USERS'],
    ['audit', 'AUDIT'],
  ];
  const monitoredJob = stravaJob ?? stravaControl?.active_job ?? null;
  const monitorStatus = stravaJobStatusLabel(
    monitoredJob?.status,
    stravaControl?.session?.state,
  );
  const monitorStageKey = stravaStageKey(
    monitoredJob?.phase,
    monitoredJob?.status,
    stravaControl?.session?.state,
  );
  const monitorStageLabel = stravaStageLabel(
    monitoredJob?.phase,
    monitoredJob?.status,
    stravaControl?.session?.state,
  );
  const monitorStageIndex = STRAVA_STAGES.findIndex(
    (stage) => stage.key === monitorStageKey,
  );
  const monitorCounters = stravaResultCounters(
    monitoredJob?.result ??
      (monitoredJob?.summary
        ? { summary: monitoredJob.summary, ora: monitoredJob.ora }
        : null),
  );
  const monitorStartedAt = monitoredJob?.started_at ?? monitoredJob?.created_at;
  const monitorCompletedAt = monitoredJob?.completed_at;
  const monitorStartMillis = monitorStartedAt
    ? new Date(monitorStartedAt).getTime()
    : null;
  const monitorEndMillis = monitorCompletedAt
    ? new Date(monitorCompletedAt).getTime()
    : null;
  const monitorElapsedSeconds =
    monitorStartMillis !== null && Number.isFinite(monitorStartMillis)
      ? Math.max(
          0,
          Math.round(
            ((monitorEndMillis !== null && Number.isFinite(monitorEndMillis)
              ? monitorEndMillis
              : stravaClock) -
              monitorStartMillis) /
              1000,
          ),
        )
      : monitorCounters.durationSeconds;
  const monitorLookback = numericValue(monitoredJob?.request?.lookback_days);
  const monitorHasJob = Boolean(monitoredJob?.job_id);
  const monitorTerminal = isTerminalStravaJob(monitoredJob?.status);
  const adminNicknameSettings = masterData?.gameplay_settings.adventurer_settings;
  const adminNicknamePattern = adminNicknameSettings?.allow_spaces
    ? adminNicknameSettings.allow_numbers
      ? '[A-Za-z0-9 ]+'
      : '[A-Za-z ]+'
    : adminNicknameSettings?.allow_numbers
      ? '[A-Za-z0-9]+'
      : '[A-Za-z]+';
  return (
    <div className="admin-center">
      <div className="admin-shell">
        <header className="admin-topbar">
          <div>
            <p className="admin-kicker">ORA ADMIN CENTER</p>
            <h1>OPERATIONS CONSOLE</h1>
          </div>
          <div className="admin-session">
            <span>
              {session.actor} · {session.role}
            </span>
            <PixelButton secondary onClick={onLogout}>
              LOG OUT
            </PixelButton>
            <button
              type="button"
              className="admin-menu-toggle"
              aria-label="Toggle admin navigation"
              aria-expanded={navOpen}
              onClick={() => setNavOpen((value) => !value)}
            >
              MENU
            </button>
          </div>
        </header>
        {error && <Status kind="error">{error}</Status>}
        {(pendingLoads > 0 || pendingAdminRequests > 0) && (
          <div className="admin-processing" role="status" aria-live="polite">
            <span className="admin-processing-spinner" aria-hidden="true" />
            {pendingAdminRequests > 0 ? 'Processing...' : 'Loading data...'}
          </div>
        )}
        {mappingFeedback && (
          <Status kind={mappingFeedback.kind === 'error' ? 'error' : 'empty'}>
            {mappingFeedback.message}
          </Status>
        )}
        <div className="admin-workspace">
          <aside className={`admin-sidebar ${navOpen ? 'open' : ''}`}>
            <nav className="admin-tabs" aria-label="Admin navigation">
              <span className="admin-nav-heading">OVERVIEW</span>
              {tabs.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={tab === key ? 'selected' : ''}
                  onClick={() => {
                    setTab(key);
                    setNavOpen(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>
          </aside>
          <main className="admin-content">
            {tab === 'dashboard' && (
              <>
                <div className="admin-kpis">
                  {dashboard && (
                    <>
                      <Kpi
                        label="ACTIVE PARTICIPANTS"
                        value={dashboard.active_participants}
                      />
                      <Kpi
                        label="ACTIVITIES"
                        value={dashboard.total_activities}
                      />
                      <Kpi
                        label="DISTANCE KM"
                        value={dashboard.total_distance_km.toFixed(1)}
                      />
                      <Kpi label="GUILDS" value={dashboard.guild_count} />
                    </>
                  )}
                </div>
                <Panel title="SERVER STATUS" icon="level.png">
                  <Status kind="empty">
                    Server-computed aggregates ·{' '}
                    {dashboard?.generated_at
                      ? new Date(dashboard.generated_at).toLocaleString()
                      : 'loading'}
                  </Status>
                </Panel>
              </>
            )}
            {tab === 'participants' && (
              <Panel title="PARTICIPANT MANAGEMENT" icon="you.png">
                <div className="admin-subtabs" role="tablist" aria-label="Participant views">
                  <button
                    type="button"
                    className={participantSubtab === 'participants' ? 'selected' : ''}
                    onClick={() => setParticipantSubtab('participants')}
                  >
                    PARTICIPANTS
                  </button>
                  <button
                    type="button"
                    className={participantSubtab === 'strava-verification' ? 'selected' : ''}
                    onClick={() => setParticipantSubtab('strava-verification')}
                  >
                    STRAVA VERIFICATION
                  </button>
                </div>
                {participantSubtab === 'participants' ? (
                <>
                {canWrite && (
                  <>
                    <form
                      className="admin-inline-form"
                      onSubmit={(event) => void createParticipant(event)}
                    >
                      <label htmlFor="new-nik">NIK<input
                        id="new-nik"
                        value={newNik}
                        onChange={(event) => setNewNik(event.target.value)}
                        required
                      /></label>
                      <label htmlFor="new-nickname">NICKNAME<input
                        id="new-nickname"
                        value={newNickname}
                        onChange={(event) => setNewNickname(event.target.value)}
                        minLength={masterData?.gameplay_settings.adventurer_settings.min_length ?? 3}
                        maxLength={masterData?.gameplay_settings.adventurer_settings.max_length ?? 16}
                        pattern={adminNicknamePattern}
                        required
                      /></label>
                      <label htmlFor="new-pin">PIN<input
                        id="new-pin"
                        type="password"
                        value={newPin}
                        onChange={(event) => setNewPin(event.target.value)}
                        minLength={4}
                        required
                      /></label>
                      <label htmlFor="new-guild">GUILD<select
                        id="new-guild"
                        value={newGuild}
                        onChange={(event) => setNewGuild(event.target.value)}
                      >
                        <option value="">NO GUILD</option>
                        {guilds.map((guild) => (
                          <option key={guild.id} value={guild.id}>
                            {guild.display_name || guild.name}
                          </option>
                        ))}
                      </select></label>
                      <button className="admin-button" type="submit">
                        CREATE PARTICIPANT
                      </button>
                    </form>
                  </>
                )}
                <form
                  className="admin-inline-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void load();
                  }}
                >
                  <label htmlFor="participant-search">SEARCH<input
                    id="participant-search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="NIK or nickname"
                  /></label>
                  <label htmlFor="participant-status-filter">STATUS<select
                    id="participant-status-filter"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                  >
                    <option value="">ALL</option>
                    <option value="active">ACTIVE</option>
                    <option value="inactive">INACTIVE</option>
                    <option value="suspended">SUSPENDED</option>
                  </select></label>
                  <button className="admin-button" type="submit">
                    SEARCH
                  </button>
                </form>
                <div
                  className="admin-table admin-participant-table"
                  role="table"
                  aria-label="Participants"
                >
                  <div className="admin-table-head" role="row">
                    <span role="columnheader">NIK</span>
                    <span role="columnheader">NICKNAME</span>
                    <span role="columnheader">GUILD</span>
                    <span role="columnheader">LEVEL</span>
                    <span role="columnheader">XP</span>
                    <span role="columnheader">KM</span>
                    <span role="columnheader">STATUS</span>
                    <span role="columnheader">ACTIONS</span>
                  </div>
                  {participants.map((person) => (
                    <div
                      className="admin-row admin-data-row"
                      key={person.id}
                      role="row"
                    >
                      <strong role="cell">
                        {person.nik || person.nik_masked}
                      </strong>
                      <span role="cell">{person.nickname || 'UNNAMED'}</span>
                      <span role="cell">{person.guild || 'NO GUILD'}</span>
                      <span role="cell">{person.current_level}</span>
                      <span role="cell">{person.total_xp}</span>
                      <span role="cell">
                        {person.total_distance_km.toFixed(1)}
                      </span>
                      {canWrite ? (
                        <select
                          className={`admin-status-select ${person.status.toLowerCase()}`}
                          value={person.status.toLowerCase()}
                          disabled={participantMutationBusy !== null}
                          aria-label={`Status ${person.nickname || person.nik_masked}`}
                          onChange={(event) =>
                            void changeParticipantStatus(
                              person.id,
                              event.target.value as
                                | 'active'
                                | 'inactive'
                                | 'suspended',
                            )
                          }
                        >
                          <option value="active">ACTIVE</option>
                          <option value="inactive">INACTIVE</option>
                          <option value="suspended">SUSPENDED</option>
                        </select>
                      ) : (
                        <span
                          className={`admin-status ${person.status.toLowerCase()}`}
                          role="cell"
                        >
                          {person.status}
                        </span>
                      )}
                      {canWrite && (
                        <details className="admin-action-menu" role="cell">
                          <summary className="admin-button">ACTIONS</summary>
                          <div className="admin-action-menu-items">
                            <button
                              className="admin-button"
                              type="button"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open');
                                openParticipantAction(person, 'edit');
                              }}
                            >
                              EDIT PROFILE
                            </button>
                            <button
                              className="admin-button"
                              type="button"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open');
                                openParticipantAction(person, 'guild');
                              }}
                            >
                              CHANGE GUILD
                            </button>
                            <button
                              className="admin-button"
                              type="button"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open');
                                openParticipantAction(person, 'pin');
                              }}
                            >
                              RESET PIN
                            </button>
                            <button
                              className="admin-button"
                              type="button"
                              disabled={participantMutationBusy !== null}
                              onClick={() =>
                                void changeParticipantStatus(
                                  person.participant_id,
                                  person.status.toLowerCase() === 'active'
                                    ? 'inactive'
                                    : 'active',
                                )
                              }
                            >
                              {participantMutationBusy === person.participant_id
                                ? 'SAVING...'
                                : person.status.toLowerCase() === 'active'
                                  ? 'DEACTIVATE'
                                  : 'ACTIVATE'}
                            </button>
                            <button
                              className="admin-button danger"
                              type="button"
                              disabled={participantMutationBusy !== null}
                              onClick={() => void archiveParticipant(person)}
                            >
                              {participantMutationBusy ===
                              `archive:${person.participant_id}`
                                ? 'ARCHIVING...'
                                : 'ARCHIVE'}
                            </button>
                            <button
                              className="admin-button danger"
                              type="button"
                              disabled={participantMutationBusy !== null}
                              onClick={() =>
                                void deleteParticipantPermanently(person)
                              }
                            >
                              {participantMutationBusy ===
                              `delete:${person.participant_id}`
                                ? 'DELETING...'
                                : 'DELETE PERMANENTLY'}
                            </button>
                          </div>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
                {participantNotice && <Status kind="empty">{participantNotice}</Status>}
                {participantAction && participantActionTarget && (
                  <PixelDialog
                    title={
                      participantAction === 'edit'
                        ? 'EDIT PARTICIPANT'
                        : participantAction === 'guild'
                          ? 'CHANGE PARTICIPANT GUILD'
                          : 'RESET PARTICIPANT PIN'
                    }
                    onClose={() => {
                      if (participantActionBusy) return;
                      setParticipantAction(null);
                      setParticipantActionTarget(null);
                    }}
                  >
                    {participantActionFeedback && (
                      <Status
                        kind={
                          participantActionFeedback.kind === 'error'
                            ? 'error'
                            : 'empty'
                        }
                      >
                        {participantActionFeedback.message}
                      </Status>
                    )}
                    <form
                      className="admin-form-grid admin-participant-action-form"
                      onSubmit={(event) => void saveParticipantAction(event)}
                    >
                      {participantAction === 'edit' && (
                        <label htmlFor="participant-edit-nickname">
                          NICKNAME
                          <input
                            id="participant-edit-nickname"
                            value={participantEditNickname}
                            onChange={(event) =>
                              setParticipantEditNickname(event.target.value)
                            }
                            minLength={masterData?.gameplay_settings.adventurer_settings.min_length ?? 3}
                            maxLength={masterData?.gameplay_settings.adventurer_settings.max_length ?? 16}
                            pattern={adminNicknamePattern}
                            required
                          />
                        </label>
                      )}
                      {participantAction === 'guild' && (
                        <label htmlFor="participant-edit-guild">
                          GUILD
                          <select
                            id="participant-edit-guild"
                            value={participantGuildId}
                            onChange={(event) =>
                              setParticipantGuildId(event.target.value)
                            }
                          >
                            <option value="">NO GUILD</option>
                            {guilds.map((guild) => (
                              <option key={guild.id} value={guild.id}>
                                {guild.display_name || guild.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {participantAction === 'pin' && (
                        <label htmlFor="participant-new-pin">
                          NEW PIN (4 DIGITS)
                          <input
                            id="participant-new-pin"
                            type="password"
                            inputMode="numeric"
                            autoComplete="new-password"
                            value={participantNewPin}
                            onChange={(event) =>
                              setParticipantNewPin(event.target.value)
                            }
                            minLength={4}
                            maxLength={4}
                            pattern="[0-9]{4}"
                            required
                          />
                        </label>
                      )}
                      <button
                        className="admin-button"
                        type="submit"
                        disabled={participantActionBusy}
                      >
                        {participantActionBusy ? 'SAVING...' : 'SAVE CHANGES'}
                      </button>
                      <button type="button" className="admin-button secondary" disabled={participantActionBusy} onClick={() => { setParticipantAction(null); setParticipantActionTarget(null); setParticipantNewPin(''); }}>CLOSE</button>
                    </form>
                  </PixelDialog>
                )}
                </>
                ) : (
                  <section className="admin-verification-panel" aria-label="Strava account verification">
                    <div className="admin-filter-grid">
                      <label>
                        SEARCH PARTICIPANT / STRAVA NAME / ID
                        <input
                          value={stravaVerificationQuery}
                          onChange={(event) => {
                            setStravaVerificationQuery(event.target.value);
                            setStravaVerificationOffset(0);
                          }}
                          placeholder="Search NIK, nickname, athlete..."
                        />
                      </label>
                      <label>
                        STATUS
                        <select
                          value={stravaVerificationStatus}
                          onChange={(event) => {
                            setStravaVerificationStatus(event.target.value);
                            setStravaVerificationOffset(0);
                          }}
                        >
                          {['ALL', 'PENDING', 'VERIFIED', 'REJECTED', 'REVOKED'].map((value) => (
                            <option key={value} value={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      <button className="admin-button" type="button" onClick={() => void load()}>
                        REFRESH
                      </button>
                    </div>
                    {stravaVerifications.length === 0 ? (
                      <Status kind="empty">NO STRAVA VERIFICATION REQUESTS</Status>
                    ) : (
                      <div className="admin-verification-list">
                        {stravaVerifications.map((item) => (
                          <article className="admin-verification-card" key={item.id}>
                            <div className="admin-verification-heading">
                              <div>
                                <strong>{item.participant_nickname || item.participant_nik || 'UNNAMED PARTICIPANT'}</strong>
                                <span>{item.participant_nik || 'NIK HIDDEN'} · {item.athlete_name || 'Unknown Strava name'}</span>
                              </div>
                              <span className={`admin-status ${item.status.toLowerCase()}`}>{item.status}</span>
                            </div>
                            <dl className="admin-verification-facts">
                              <div><dt>ATHLETE ID</dt><dd>{item.athlete_id}</dd></div>
                              <div><dt>ACTIVITY ID</dt><dd>{item.activity_id || '—'}</dd></div>
                              <div><dt>SUBMITTED</dt><dd>{new Date(item.submitted_at).toLocaleString()}</dd></div>
                              <div><dt>REVIEWED</dt><dd>{item.reviewed_at ? new Date(item.reviewed_at).toLocaleString() : '—'}</dd></div>
                            </dl>
                            {item.source_url && <a href={item.source_url} target="_blank" rel="noreferrer">OPEN STRAVA LINK</a>}
                            {item.rejection_reason && <p className="admin-field-hint">{item.rejection_reason}</p>}
                            {canMap && (
                              <div className="admin-actions">
                                {item.status === 'PENDING' && (
                                  <>
                                    <button className="admin-button" type="button" disabled={stravaVerificationBusy !== null} onClick={() => void verifyStravaAccount(item)}>
                                      {stravaVerificationBusy === item.id ? 'VERIFYING...' : 'VERIFY'}
                                    </button>
                                    <button className="admin-button danger" type="button" disabled={stravaVerificationBusy !== null} onClick={() => void rejectStravaAccount(item)}>
                                      REJECT
                                    </button>
                                  </>
                                )}
                                {item.status === 'VERIFIED' && (
                                  session.role === 'SUPER_ADMIN' ? (
                                    <button className="admin-button danger" type="button" disabled={stravaVerificationBusy !== null} onClick={() => void unbindStravaAccount(item)}>
                                      {stravaVerificationBusy === item.id ? 'UNBINDING...' : 'UNBIND BINDING'}
                                    </button>
                                  ) : (
                                    <button className="admin-button danger" type="button" disabled={stravaVerificationBusy !== null} onClick={() => void revokeStravaAccount(item)}>
                                      {stravaVerificationBusy === item.id ? 'REVOKING...' : 'REVOKE BINDING'}
                                    </button>
                                  )
                                )}
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                    <div className="admin-pagination" aria-label="Strava verification pages">
                      <span>{stravaVerificationTotal ? stravaVerificationOffset + 1 : 0}–{Math.min(stravaVerificationOffset + stravaVerifications.length, stravaVerificationTotal)} of {stravaVerificationTotal}</span>
                      <button className="admin-button secondary" type="button" disabled={stravaVerificationOffset === 0} onClick={() => setStravaVerificationOffset(Math.max(0, stravaVerificationOffset - 50))}>PREVIOUS</button>
                      <button className="admin-button secondary" type="button" disabled={stravaVerificationOffset + stravaVerifications.length >= stravaVerificationTotal} onClick={() => setStravaVerificationOffset(stravaVerificationOffset + 50)}>NEXT</button>
                    </div>
                  </section>
                )}
              </Panel>
            )}
            {tab === 'guilds' && (
              <Panel title="GUILD MANAGEMENT" icon="guild.png">
                {canWrite && (
                  <form
                    className="admin-inline-form"
                    onSubmit={(event) => void createGuild(event)}
                  >
                    <label htmlFor="guild-management-name">GUILD NAME</label>
                    <input
                      id="guild-management-name"
                      value={newGuild}
                      onChange={(event) => setNewGuild(event.target.value)}
                      required
                    />
                    <button className="admin-button" type="submit">
                      ADD GUILD
                    </button>
                  </form>
                )}
                {guilds.map((guild) => (
                  <div className="admin-row" key={guild.id}>
                    <strong>{guild.display_name || guild.name}</strong>
                    <span>
                      {guild.member_count} current members ·{' '}
                      {guild.membership_history_count} membership history ·{' '}
                      {guild.total_xp} XP · {guild.total_distance_km.toFixed(2)}{' '}
                      KM
                    </span>
                    <span className={`admin-status ${guild.status}`}>
                      {guild.status}
                    </span>
                    {canWrite && (
                      <>
                        <button
                          className="admin-button"
                          type="button"
                          onClick={() => void toggleGuild(guild)}
                        >
                          {guild.status.toLowerCase() === 'active'
                            ? 'DEACTIVATE'
                            : 'REACTIVATE'}
                        </button>
                        <button
                          className="admin-button danger"
                          type="button"
                          disabled={guild.membership_history_count > 0}
                          title={
                            guild.membership_history_count > 0
                              ? 'Membership history is retained; deactivate this guild instead.'
                              : 'Delete guild'
                          }
                          onClick={() => void removeGuild(guild)}
                        >
                          {guild.membership_history_count > 0
                            ? 'DELETE BLOCKED'
                            : 'DELETE'}
                        </button>
                      </>
                    )}
                    {guild.membership_history_count > 0 && (
                      <small className="admin-field-hint" role="status">
                        Cannot delete: {guild.membership_history_count}{' '}
                        historical membership record
                        {guild.membership_history_count === 1 ? '' : 's'}{' '}
                        retained. Deactivate instead.
                      </small>
                    )}
                  </div>
                ))}
              </Panel>
            )}
            {tab === 'import' && (
              <Panel title="CSV / EXCEL IMPORT PREVIEW" icon="adventure.png">
                <p>
                  Paste CSV content for preview. XLSX payloads are accepted by
                  the API as base64.
                </p>
                <textarea
                  className="admin-textarea"
                  value={csv}
                  onChange={(event) => setCsv(event.target.value)}
                  aria-label="Participant CSV content"
                />
                <div className="admin-actions">
                  <a
                    className="admin-button admin-link-button"
                    href="/api/v1/admin/participants/import/template"
                    download="ora-participants-template.xlsx"
                  >
                    DOWNLOAD XLSX TEMPLATE
                  </a>
                  <button
                    className="admin-button"
                    type="button"
                    onClick={() => void previewImport()}
                  >
                    PREVIEW VALIDATION
                  </button>
                  {preview && canWrite && (
                    <button
                      className="admin-button"
                      type="button"
                      onClick={() => void commitImport()}
                      disabled={preview.error_count > 0}
                    >
                      COMMIT {preview.valid_count} ROWS
                    </button>
                  )}
                </div>
                {preview && (
                  <Status kind={preview.error_count ? 'error' : 'empty'}>
                    {preview.valid_count} valid · {preview.error_count} errors
                  </Status>
                )}
              </Panel>
            )}
            {tab === 'mapping' && (
              <Panel title="STRAVA INTEGRATION" icon="guild.png">
                <div
                  className="admin-subtabs"
                  role="tablist"
                  aria-label="Strava views"
                >
                  <button
                    type="button"
                    className={stravaSubtab === 'control' ? 'selected' : ''}
                    onClick={() => setStravaSubtab('control')}
                  >
                    ACCOUNT &amp; SESSION
                  </button>
                  <button
                    type="button"
                    className={stravaSubtab === 'history' ? 'selected' : ''}
                    onClick={() => setStravaSubtab('history')}
                  >
                    ACTIVITY HISTORY
                  </button>
                </div>
                {stravaSubtab === 'control' ? (
                  <div className="admin-strava-control">
                    <div className="admin-kpis">
                      <Kpi
                        label="SERVICE"
                        value={displayValue(
                          stravaControl?.server,
                          'NOT CONFIGURED',
                        )}
                      />
                      <Kpi
                        label="SESSION"
                        value={stravaSessionLabel(stravaControl?.session)}
                      />
                      <Kpi
                        label="ORA DELIVERY"
                        value={displayValue(
                          stravaControl?.ora?.connection_status,
                        )}
                      />
                      <Kpi
                        label="SCHEDULER"
                        value={stravaControl?.scheduler?.enabled ? 'ON' : 'OFF'}
                      />
                    </div>
                    {stravaLoginRequired && (
                      <Status kind="error">
                        {stravaCurrentSessionLabel ===
                        'WAITING FOR CONFIRMATION'
                          ? 'Strava authentication is active, but the trusted athlete is not confirmed. Review the observed athlete and confirm the account before syncing.'
                          : stravaCurrentSessionLabel === 'ACCOUNT MISMATCH'
                            ? 'The authenticated Strava athlete does not match the trusted account. Sync is blocked until the account is reviewed.'
                            : stravaCurrentSessionLabel === 'FAILED'
                              ? 'Strava recovery failed. Review the recovery history and use Re-login Now or secure manual login.'
                              : 'Manual Strava authentication is required before syncing.'}
                      </Status>
                    )}
                    <section className="admin-strava-control-card admin-strava-account-card">
                      <h3>ACCOUNT &amp; SESSION</h3>
                      <p className="admin-field-hint">
                        These settings are saved on the VPS STRAVA_SYNC service.
                        They do not change the ROG deployment.
                      </p>
                      {session.permissions.includes('strava.sync') ? (
                        <div className="admin-form-grid">
                          <label htmlFor="strava-target-google-email">
                            TARGET GOOGLE EMAIL
                            <input
                              id="strava-target-google-email"
                              type="email"
                              value={stravaGoogleEmail}
                              onChange={(event) =>
                                setStravaGoogleEmail(event.target.value)
                              }
                              autoComplete="off"
                              placeholder="owner@example.com"
                            />
                          </label>
                          <label htmlFor="strava-max-recovery-attempts">
                            MAX RECOVERY ATTEMPTS
                            <select
                              id="strava-max-recovery-attempts"
                              value={stravaMaxRecoveryAttempts}
                              onChange={(event) =>
                                setStravaMaxRecoveryAttempts(event.target.value)
                              }
                            >
                              <option value="1">1 ATTEMPT</option>
                              <option value="2">2 ATTEMPTS</option>
                            </select>
                          </label>
                          <label
                            className="admin-checkbox-label"
                            htmlFor="strava-auto-recovery"
                          >
                            <input
                              id="strava-auto-recovery"
                              type="checkbox"
                              checked={stravaAutoRecovery}
                              onChange={(event) =>
                                setStravaAutoRecovery(event.target.checked)
                              }
                            />
                            AUTO RE-LOGIN
                          </label>
                          <div className="admin-actions">
                            {stravaCanConfirm && (
                              <button
                                className="admin-button"
                                type="button"
                                onClick={() => void confirmStravaAccount()}
                                disabled={stravaAccountBusy !== ''}
                              >
                                {stravaAccountBusy === 'confirm'
                                  ? 'CONFIRMING...'
                                  : 'CONFIRM ACCOUNT'}
                              </button>
                            )}
                            <button
                              className="admin-button"
                              type="button"
                              onClick={() => void saveStravaAccountSettings()}
                              disabled={stravaAccountBusy !== ''}
                            >
                              {stravaAccountBusy === 'save'
                                ? 'SAVING...'
                                : 'SAVE SETTINGS'}
                            </button>
                            <button
                              className="admin-button secondary"
                              type="button"
                              onClick={() => void checkStravaSession()}
                              disabled={stravaAccountBusy !== ''}
                            >
                              {stravaAccountBusy === 'check'
                                ? 'CHECKING...'
                                : 'CHECK SESSION'}
                            </button>
                            <button
                              className="admin-button secondary"
                              type="button"
                              onClick={() => void reconnectStravaSession()}
                              disabled={stravaAccountBusy !== ''}
                            >
                              {stravaAccountBusy === 'reconnect'
                                ? 'RECOVERING...'
                                : 'RE-LOGIN NOW'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="admin-field-hint">
                          Read-only for this role. Account recovery settings
                          require STRAVA_SYNC permission.
                        </p>
                      )}
                      <div className="admin-strava-account-facts">
                        <span>
                          LIFECYCLE:{' '}
                          <strong>{stravaCurrentSessionLabel}</strong>
                        </span>
                        <span>
                          AUTHENTICATION:{' '}
                          <strong>
                            {stravaAuthenticationLabel(stravaCurrentSession)}
                          </strong>
                        </span>
                        <span>
                          TRUSTED IDENTITY:{' '}
                          <strong>
                            {displayValue(
                              stravaAccount?.account
                                .trusted_strava_account_status ??
                                stravaAccount?.account
                                  .identity_verification_status,
                              'UNCONFIRMED',
                            )}
                          </strong>
                        </span>
                        <span>
                          STRAVA ATHLETE:{' '}
                          <strong>
                            {displayValue(
                              stravaAccount?.account.bound_strava_athlete_id ??
                                stravaCurrentSession?.observed_athlete_id,
                              'UNCONFIRMED',
                            )}
                          </strong>
                        </span>
                        <span>
                          IDENTITY:{' '}
                          <strong>
                            {displayValue(
                              stravaAccount?.account
                                .identity_verification_status,
                              'UNCONFIRMED',
                            )}
                          </strong>
                        </span>
                        <span>
                          LAST SUCCESSFUL LOGIN:{' '}
                          <strong>
                            {displayValue(
                              stravaAccount?.account
                                .last_successful_authentication ??
                                stravaCurrentSession?.last_successful_authentication,
                            )}
                          </strong>
                        </span>
                        <span>
                          RECOVERY:{' '}
                          <strong>
                            {displayValue(stravaCurrentSession?.detail, 'Idle')}
                          </strong>
                        </span>
                      </div>
                      <details className="admin-strava-recovery-history">
                        <summary>RECOVERY HISTORY</summary>
                        {stravaRecoveryHistory.length ? (
                          <ul>
                            {stravaRecoveryHistory
                              .slice(0, 5)
                              .map((item, index) => (
                                <li
                                  key={`${item.changed_at ?? 'recovery'}-${index}`}
                                >
                                  <strong>{displayValue(item.result)}</strong>{' '}
                                  {displayValue(item.changed_at)} —{' '}
                                  {displayValue(
                                    item.sanitized_error,
                                    'No error',
                                  )}
                                </li>
                              ))}
                          </ul>
                        ) : (
                          <p className="admin-field-hint">
                            No recovery attempts recorded.
                          </p>
                        )}
                      </details>
                    </section>
                    <div
                      className="admin-strava-control-grid admin-strava-disabled-operations"
                      aria-hidden="true"
                    >
                      <section className="admin-strava-control-card">
                        <h3>SYNC OPERATIONS</h3>
                        <p className="admin-field-hint">
                          Starts one controlled scrape job. Progress is read
                          from the existing STRAVA_SYNC job status.
                        </p>
                        <label htmlFor="strava-lookback-days">
                          LOOKBACK DAYS
                          <select
                            id="strava-lookback-days"
                            value={stravaLookbackDays}
                            onChange={(event) =>
                              setStravaLookbackDays(event.target.value)
                            }
                          >
                            <option value="0">TODAY ONLY</option>
                            <option value="1">1 DAY</option>
                            <option value="2">2 DAYS</option>
                            <option value="7">7 DAYS</option>
                            <option value="14">14 DAYS</option>
                          </select>
                        </label>
                        <div className="admin-actions">
                          <button
                            className="admin-button"
                            type="button"
                            onClick={() => void syncStravaNow()}
                            disabled={
                              stravaSyncBusy ||
                              stravaJobActive ||
                              stravaLoginRequired ||
                              monitorStatus === 'LOGIN REQUIRED'
                            }
                          >
                            {stravaSyncBusy || stravaJobActive
                              ? 'SYNCING...'
                              : 'SYNC NOW'}
                          </button>
                          {session.permissions.includes('strava.retry') && (
                            <>
                              <button
                                className="admin-button secondary"
                                type="button"
                                onClick={() => void retryStrava('pending')}
                                disabled={Boolean(stravaRetryBusy)}
                              >
                                {stravaRetryBusy === 'pending'
                                  ? 'RETRYING...'
                                  : 'RETRY PENDING'}
                              </button>
                              <button
                                className="admin-button secondary"
                                type="button"
                                onClick={() => void retryStrava('unmapped')}
                                disabled={Boolean(stravaRetryBusy)}
                              >
                                {stravaRetryBusy === 'unmapped'
                                  ? 'RETRYING...'
                                  : 'RETRY UNMAPPED'}
                              </button>
                            </>
                          )}
                        </div>
                        <dl className="admin-strava-metrics">
                          <div>
                            <dt>PENDING</dt>
                            <dd>
                              {displayValue(stravaControl?.sync?.PENDING, '0')}
                            </dd>
                          </div>
                          <div>
                            <dt>SYNCED</dt>
                            <dd>
                              {displayValue(stravaControl?.sync?.SYNCED, '0')}
                            </dd>
                          </div>
                          <div>
                            <dt>UNMAPPED</dt>
                            <dd>
                              {displayValue(stravaControl?.sync?.UNMAPPED, '0')}
                            </dd>
                          </div>
                          <div>
                            <dt>FAILED</dt>
                            <dd>
                              {displayValue(stravaControl?.sync?.FAILED, '0')}
                            </dd>
                          </div>
                        </dl>
                      </section>
                      <section className="admin-strava-control-card">
                        <h3>SCHEDULER</h3>
                        <p className="admin-field-hint">
                          Local VPS scheduler only. Date scope is fixed to
                          TODAY_ONLY and timezone is Asia/Jakarta.
                        </p>
                        {session.permissions.includes('strava.scheduler') ? (
                          <div className="admin-form-grid admin-strava-scheduler-form">
                            <label htmlFor="strava-scheduler-enabled">
                              ENABLED
                              <select
                                id="strava-scheduler-enabled"
                                value={
                                  stravaSchedulerEnabled ? 'true' : 'false'
                                }
                                onChange={(event) =>
                                  setStravaSchedulerEnabled(
                                    event.target.value === 'true',
                                  )
                                }
                              >
                                <option value="false">DISABLED</option>
                                <option value="true">ENABLED</option>
                              </select>
                            </label>
                            <label htmlFor="strava-scheduler-interval">
                              INTERVAL
                              <select
                                id="strava-scheduler-interval"
                                value={stravaSchedulerInterval}
                                onChange={(event) =>
                                  setStravaSchedulerInterval(event.target.value)
                                }
                              >
                                <option value="30">30 MINUTES</option>
                                <option value="60">60 MINUTES</option>
                                <option value="120">120 MINUTES</option>
                                <option value="360">6 HOURS</option>
                              </select>
                            </label>
                            <button
                              className="admin-button"
                              type="button"
                              onClick={() => void updateStravaScheduler()}
                              disabled={stravaSchedulerBusy}
                            >
                              {stravaSchedulerBusy
                                ? 'SAVING...'
                                : 'SAVE SCHEDULER'}
                            </button>
                          </div>
                        ) : (
                          <p className="admin-field-hint">
                            Read-only for this role. Scheduler changes require
                            SUPER_ADMIN permission.
                          </p>
                        )}
                        <div className="admin-strava-scheduler-facts">
                          <span>TIMEZONE: Asia/Jakarta</span>
                          <span>DATE SCOPE: TODAY_ONLY</span>
                          <span>
                            CONFIG VERSION:{' '}
                            {displayValue(stravaScheduler?.config_version)}
                          </span>
                        </div>
                      </section>
                    </div>
                    {monitorHasJob && (
                      <section
                        className="admin-strava-progress admin-strava-disabled-operations"
                        aria-hidden="true"
                        aria-label="Strava synchronization progress"
                      >
                        <div className="admin-strava-progress-heading">
                          <div>
                            <h3>SYNC PROGRESS</h3>
                            <p className="admin-field-hint">
                              Job {displayValue(monitoredJob?.job_id)}
                            </p>
                          </div>
                          <span
                            className={`admin-strava-job-status ${monitorStatus
                              .toLowerCase()
                              .replaceAll(' ', '-')}`}
                            role="status"
                            aria-live="polite"
                          >
                            {monitorStatus}
                          </span>
                        </div>
                        <div
                          className={`admin-strava-progress-bar ${
                            monitorTerminal ? 'complete' : 'indeterminate'
                          }`}
                          role="progressbar"
                          aria-label="Strava synchronization progress"
                          aria-valuetext={`${monitorStatus}: ${monitorStageLabel}`}
                          {...(monitorTerminal ? { 'aria-valuenow': 100 } : {})}
                        >
                          <span />
                        </div>
                        <div className="admin-strava-job-facts">
                          <span>
                            STAGE: <strong>{monitorStageLabel}</strong>
                          </span>
                          <span>
                            STARTED:{' '}
                            <strong>
                              {monitorStartedAt
                                ? new Date(monitorStartedAt).toLocaleString()
                                : '—'}
                            </strong>
                          </span>
                          <span>
                            ELAPSED:{' '}
                            <strong>
                              {monitorElapsedSeconds === null
                                ? '—'
                                : `${monitorElapsedSeconds}s`}
                            </strong>
                          </span>
                          <span>
                            LOOKBACK:{' '}
                            <strong>
                              {monitorLookback === null
                                ? '—'
                                : `${monitorLookback} day${monitorLookback === 1 ? '' : 's'}`}
                            </strong>
                          </span>
                        </div>
                        <ol
                          className="admin-strava-stage-list"
                          aria-label="Synchronization stages"
                        >
                          {STRAVA_STAGES.map((stage, index) => {
                            const state =
                              monitorStageIndex >= 0 &&
                              index < monitorStageIndex
                                ? 'complete'
                                : index === monitorStageIndex
                                  ? 'current'
                                  : 'pending';
                            return (
                              <li
                                className={`admin-strava-stage ${state}`}
                                key={stage.key}
                              >
                                <span aria-hidden="true">
                                  {state === 'complete'
                                    ? '✓'
                                    : state === 'current'
                                      ? '◆'
                                      : '○'}
                                </span>
                                {stage.label}
                              </li>
                            );
                          })}
                        </ol>
                        {monitorStatus === 'LOGIN REQUIRED' && (
                          <Status kind="error">
                            LOGIN REQUIRED — authenticate manually in the secure
                            Chromium profile, then refresh session status before
                            starting another sync.
                          </Status>
                        )}
                        {monitorStatus === 'FAILED' && (
                          <Status kind="error">
                            {displayValue(
                              monitoredJob?.error,
                              'Synchronization failed. Check STRAVA_SYNC logs and session status before retrying.',
                            )}
                          </Status>
                        )}
                        {monitorStatus === 'CANCELLED' && (
                          <Status kind="error">
                            Synchronization was cancelled. Review the job state
                            before retrying.
                          </Status>
                        )}
                        {(monitorStatus === 'COMPLETED' ||
                          monitorCounters.discovered !== null ||
                          monitorCounters.unique !== null ||
                          monitorCounters.delivered !== null) && (
                          <>
                            <div className="admin-strava-completion-heading">
                              <h4>
                                {monitorTerminal
                                  ? 'COMPLETION SUMMARY'
                                  : 'LIVE COUNTERS'}
                              </h4>
                              <span>
                                {monitorTerminal && monitorCompletedAt
                                  ? `COMPLETED ${new Date(monitorCompletedAt).toLocaleString()}`
                                  : monitorTerminal
                                    ? 'COMPLETED'
                                    : 'UPDATED FROM JOB STATUS'}
                              </span>
                            </div>
                            <dl className="admin-strava-completion-grid">
                              {[
                                ['DISCOVERED', monitorCounters.discovered],
                                ['UNIQUE', monitorCounters.unique],
                                ['NEW', monitorCounters.newActivities],
                                ['DELIVERED', monitorCounters.delivered],
                                ['DUPLICATES', monitorCounters.oraDuplicates],
                                [
                                  'DUPLICATES SKIPPED',
                                  monitorCounters.duplicates,
                                ],
                                [
                                  'PENDING MAPPING',
                                  monitorCounters.pendingMapping,
                                ],
                                ['FAILED RECORDS', monitorCounters.failed],
                                [
                                  'DURATION',
                                  monitorCounters.durationSeconds === null
                                    ? null
                                    : `${monitorCounters.durationSeconds}s`,
                                ],
                              ].map(([label, value]) => (
                                <div key={label}>
                                  <dt>{label}</dt>
                                  <dd>{displayValue(value)}</dd>
                                </div>
                              ))}
                            </dl>
                          </>
                        )}
                      </section>
                    )}
                  </div>
                ) : stravaSubtab === 'athletes' ? (
                  <>
                    <div className="admin-kpis">
                      <Kpi label="TOTAL ATHLETES" value={stravaAthleteTotal} />
                      <Kpi label="MAPPED" value={stravaAthleteMappedCount} />
                      <Kpi
                        label="UNMAPPED"
                        value={stravaAthleteUnmappedCount}
                      />
                    </div>
                    {athleteCreateFeedback && (
                      <Status
                        kind={
                          athleteCreateFeedback.kind === 'error'
                            ? 'error'
                            : 'empty'
                        }
                      >
                        {athleteCreateFeedback.message}
                      </Status>
                    )}
                    {canMap && (
                      <div className="admin-toolbar">
                        <p className="admin-field-hint">
                          Register an athlete before the first sync or activity,
                          then map it to a participant.
                        </p>
                        <button
                          className="admin-button"
                          type="button"
                          onClick={() => {
                            setAthleteCreateFeedback(null);
                            setAthleteCreateOpen(true);
                          }}
                        >
                          ADD ATHLETE
                        </button>
                      </div>
                    )}
                    <div className="admin-filter-grid">
                      <label>
                        SEARCH ATHLETE / ID / NIK / NICKNAME
                        <input
                          value={stravaAthleteQuery}
                          onChange={(event) => {
                            setStravaAthleteQuery(event.target.value);
                            setStravaAthleteOffset(0);
                          }}
                          placeholder="Search all athletes"
                        />
                      </label>
                      <label>
                        MAPPING
                        <select
                          value={stravaAthleteStatus}
                          onChange={(event) => {
                            setStravaAthleteStatus(event.target.value);
                            setStravaAthleteOffset(0);
                          }}
                        >
                          <option value="">ALL</option>
                          <option value="MAPPED">MAPPED</option>
                          <option value="UNMAPPED">UNMAPPED</option>
                        </select>
                      </label>
                      <label>
                        GUILD
                        <select
                          value={stravaAthleteGuild}
                          onChange={(event) => {
                            setStravaAthleteGuild(event.target.value);
                            setStravaAthleteOffset(0);
                          }}
                        >
                          <option value="">ALL GUILDS</option>
                          {guilds.map((guild) => (
                            <option key={guild.id} value={guild.id}>
                              {guild.display_name || guild.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        ROWS
                        <select
                          value={stravaAthleteLimit}
                          onChange={(event) => {
                            setStravaAthleteLimit(Number(event.target.value));
                            setStravaAthleteOffset(0);
                          }}
                        >
                          {[10, 25, 50, 100].map((size) => (
                            <option key={size} value={size}>
                              {size}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="admin-button secondary"
                        type="button"
                        onClick={() => {
                          setStravaAthleteQuery('');
                          setStravaAthleteStatus('');
                          setStravaAthleteGuild('');
                          setStravaAthleteLimit(25);
                          setStravaAthleteOffset(0);
                        }}
                      >
                        CLEAR FILTERS
                      </button>
                    </div>
                    <div
                      className="admin-table admin-strava-table"
                      role="table"
                      aria-label="Strava athletes"
                    >
                      <div className="admin-table-head" role="row">
                        <span role="columnheader">NAMA STRAVA</span>
                        <span role="columnheader">ATHLETE ID</span>
                        <span role="columnheader">SOURCE</span>
                        <span role="columnheader">PARTICIPANT</span>
                        <span role="columnheader">GUILD</span>
                        <span role="columnheader">ACTIVITIES</span>
                        <span role="columnheader">STATUS</span>
                        <span role="columnheader">ACTION</span>
                      </div>
                      {athletes.map((athlete) => (
                        <div
                          className="admin-row admin-data-row"
                          role="row"
                          key={athlete.athlete_id}
                        >
                          <strong role="cell">
                            {athlete.athlete_name || '—'}
                          </strong>
                          <span role="cell">{athlete.athlete_id}</span>
                          <span role="cell">
                            {athlete.source === 'MANUAL_REGISTRATION'
                              ? 'MANUAL REGISTRATION'
                              : 'STRAVA SYNC'}
                          </span>
                          <span role="cell">
                            {athlete.participant?.nickname ||
                              athlete.participant?.nik_masked ||
                              '—'}
                          </span>
                          <span role="cell">
                            {athlete.participant?.guild || '—'}
                          </span>
                          <span role="cell">
                            <strong>{athlete.synced_activity_count}</strong>{' '}
                            synced
                            <br />
                            <span className="admin-field-hint">
                              {athlete.pending_activity_count} pending
                            </span>
                          </span>
                          <span
                            role="cell"
                            className={`admin-status ${athlete.mapped ? 'active' : 'inactive'}`}
                          >
                            {athlete.mapped ? 'MAPPED' : 'UNMAPPED'}
                          </span>
                          {canMap && (
                            <div className="admin-row-actions" role="cell">
                              {athlete.mapped && athlete.mapping_id ? (
                                <>
                                  <button
                                    className="admin-button"
                                    type="button"
                                    disabled={mappingBusy !== null}
                                    onClick={() => {
                                      setMappingFeedback(null);
                                      setMappingAthlete(athlete);
                                      setAthleteId(athlete.athlete_id);
                                      setParticipantId(
                                        athlete.participant?.nik ||
                                          athlete.participant?.nickname ||
                                          '',
                                      );
                                      setMappingOpen(true);
                                    }}
                                  >
                                    CHANGE MAPPING
                                  </button>
                                  <button
                                    className="admin-button danger"
                                    type="button"
                                    disabled={mappingBusy !== null}
                                    onClick={() =>
                                      void toggleDirectoryMapping(
                                        athlete.mapping_id!,
                                        true,
                                      )
                                    }
                                  >
                                    UNMAP
                                  </button>
                                </>
                              ) : (
                                <button
                                  className="admin-button"
                                  type="button"
                                  disabled={mappingBusy !== null}
                                  onClick={() => {
                                    setMappingFeedback(null);
                                    setMappingAthlete(athlete);
                                    setAthleteId(athlete.athlete_id);
                                    setParticipantId('');
                                    setMappingOpen(true);
                                  }}
                                >
                                  MAPPING
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    <div
                      className="admin-pagination"
                      aria-label="Strava athlete pages"
                    >
                      <span>
                        {stravaAthleteTotal ? stravaAthleteOffset + 1 : 0}–
                        {Math.min(
                          stravaAthleteOffset + athletes.length,
                          stravaAthleteTotal,
                        )}{' '}
                        of {stravaAthleteTotal}
                      </span>
                      <button
                        className="admin-button secondary"
                        type="button"
                        disabled={stravaAthleteOffset === 0}
                        onClick={() =>
                          setStravaAthleteOffset(
                            Math.max(
                              0,
                              stravaAthleteOffset - stravaAthleteLimit,
                            ),
                          )
                        }
                      >
                        PREVIOUS
                      </button>
                      <button
                        className="admin-button secondary"
                        type="button"
                        disabled={
                          stravaAthleteOffset + athletes.length >=
                          stravaAthleteTotal
                        }
                        onClick={() =>
                          setStravaAthleteOffset(
                            stravaAthleteOffset + stravaAthleteLimit,
                          )
                        }
                      >
                        NEXT
                      </button>
                    </div>
                    {athleteCreateOpen && (
                      <PixelDialog
                        title="ADD STRAVA ATHLETE"
                        onClose={() => setAthleteCreateOpen(false)}
                      >
                        <p className="admin-field-hint">
                          Manual registration does not verify account ownership.
                          STRAVA_SYNC may update this name later.
                        </p>
                        <form
                          className="admin-form-grid"
                          onSubmit={(event) => void createStravaAthlete(event)}
                        >
                          <label htmlFor="manual-athlete-id">
                            STRAVA ATHLETE ID
                            <input
                              id="manual-athlete-id"
                              value={athleteCreateId}
                              onChange={(event) =>
                                setAthleteCreateId(event.target.value)
                              }
                              inputMode="numeric"
                              pattern="[0-9]+"
                              required
                            />
                          </label>
                          <label htmlFor="manual-athlete-name">
                            ATHLETE NAME
                            <input
                              id="manual-athlete-name"
                              value={athleteCreateName}
                              onChange={(event) =>
                                setAthleteCreateName(event.target.value)
                              }
                              maxLength={160}
                              required
                            />
                          </label>
                          <button
                            className="admin-button"
                            type="submit"
                            disabled={athleteCreateBusy}
                          >
                            {athleteCreateBusy
                              ? 'SAVING...'
                              : 'REGISTER ATHLETE'}
                          </button>
                        </form>
                      </PixelDialog>
                    )}
                  </>
                ) : (
                  <>
                    <div className="admin-filter-grid">
                      <label>
                        SEARCH ACTIVITY / ATHLETE / PARTICIPANT
                        <input
                          value={stravaHistoryQuery}
                          onChange={(event) => {
                            setStravaHistoryQuery(event.target.value);
                            setStravaHistoryOffset(0);
                          }}
                          placeholder="Search all activity history"
                        />
                      </label>
                      <AdminDateTimeFields
                        idPrefix="strava-history-from"
                        label="FROM DATE"
                        date={stravaHistoryFromDate}
                        time=""
                        onDateChange={(value) => {
                          setStravaHistoryFromDate(value);
                          setStravaHistoryOffset(0);
                        }}
                        onTimeChange={() => undefined}
                        required={false}
                        showTime={false}
                      />
                      <AdminDateTimeFields
                        idPrefix="strava-history-to"
                        label="TO DATE"
                        date={stravaHistoryToDate}
                        time=""
                        onDateChange={(value) => {
                          setStravaHistoryToDate(value);
                          setStravaHistoryOffset(0);
                        }}
                        onTimeChange={() => undefined}
                        required={false}
                        showTime={false}
                      />
                      <label>
                        STATUS
                        <select
                          value={stravaHistoryStatus}
                          onChange={(event) => {
                            setStravaHistoryStatus(event.target.value);
                            setStravaHistoryOffset(0);
                          }}
                        >
                          <option value="">ALL</option>
                          <option value="SYNCED">SYNCED</option>
                          <option value="PENDING_MAPPING">
                            PENDING MAPPING
                          </option>
                          <option value="DUPLICATE">DUPLICATE</option>
                          <option value="FAILED">FAILED</option>
                        </select>
                      </label>
                      <label>
                        GUILD
                        <select
                          value={stravaHistoryGuild}
                          onChange={(event) => {
                            setStravaHistoryGuild(event.target.value);
                            setStravaHistoryOffset(0);
                          }}
                        >
                          <option value="">ALL GUILDS</option>
                          {guilds.map((guild) => (
                            <option
                              key={guild.id}
                              value={guild.display_name || guild.name}
                            >
                              {guild.display_name || guild.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        ROWS
                        <select
                          value={stravaHistoryLimit}
                          onChange={(event) => {
                            setStravaHistoryLimit(Number(event.target.value));
                            setStravaHistoryOffset(0);
                          }}
                        >
                          {[10, 25, 50, 100].map((size) => (
                            <option key={size} value={size}>
                              {size}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="admin-button secondary"
                        type="button"
                        onClick={() => {
                          setStravaHistoryQuery('');
                          setStravaHistoryStatus('');
                          setStravaHistoryGuild('');
                          setStravaHistoryFromDate('');
                          setStravaHistoryToDate('');
                          setStravaHistoryLimit(25);
                          setStravaHistoryOffset(0);
                        }}
                      >
                        CLEAR FILTERS
                      </button>
                    </div>
                    <div
                      className="admin-filter-result-count"
                      aria-live="polite"
                    >
                      {stravaHistoryTotal} ACTIVITIES
                    </div>
                    <div
                      className="admin-table admin-strava-table admin-strava-history-table"
                      role="table"
                      aria-label="Strava activity history"
                    >
                      <div className="admin-table-head" role="row">
                        <span role="columnheader">NAMA STRAVA</span>
                        <span role="columnheader">ATHLETE ID</span>
                        <span role="columnheader">ACTIVITY</span>
                        <span role="columnheader">PARTICIPANT</span>
                        <span role="columnheader">DATE</span>
                        <span role="columnheader">KM</span>
                        <span role="columnheader">GAMEPLAY</span>
                        <span role="columnheader">STATUS</span>
                      </div>
                      {stravaHistory.map((item) => (
                        <div
                          className="admin-row admin-data-row"
                          role="row"
                          key={item.id}
                        >
                          <span role="cell">{item.athlete_name || '—'}</span>
                          <span role="cell">{item.athlete_id || '—'}</span>
                          <strong role="cell">{item.activity_id}</strong>
                          <span role="cell">
                            {item.participant_nickname ||
                              item.participant_nik ||
                              'PENDING MAPPING'}
                          </span>
                          <span role="cell">
                            {item.started_at
                              ? new Date(item.started_at).toLocaleString(
                                  'id-ID',
                                )
                              : '—'}
                          </span>
                          <span role="cell">{item.distance_km ?? '—'}</span>
                          <span role="cell">
                            {item.history_only ? 'HISTORY ONLY' : 'GAMEPLAY'}
                          </span>
                          <span role="cell" className="admin-status">
                            {item.status}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div
                      className="admin-pagination"
                      aria-label="Strava activity history pages"
                    >
                      <span>
                        {stravaHistoryTotal ? stravaHistoryOffset + 1 : 0}–
                        {Math.min(
                          stravaHistoryOffset + stravaHistory.length,
                          stravaHistoryTotal,
                        )}{' '}
                        of {stravaHistoryTotal}
                      </span>
                      <button
                        className="admin-button secondary"
                        type="button"
                        disabled={stravaHistoryOffset === 0}
                        onClick={() =>
                          setStravaHistoryOffset(
                            Math.max(
                              0,
                              stravaHistoryOffset - stravaHistoryLimit,
                            ),
                          )
                        }
                      >
                        PREVIOUS
                      </button>
                      <button
                        className="admin-button secondary"
                        type="button"
                        disabled={
                          stravaHistoryOffset + stravaHistory.length >=
                          stravaHistoryTotal
                        }
                        onClick={() =>
                          setStravaHistoryOffset(
                            stravaHistoryOffset + stravaHistoryLimit,
                          )
                        }
                      >
                        NEXT
                      </button>
                    </div>
                  </>
                )}
                {mappingOpen && mappingAthlete && (
                  <PixelDialog
                    title={
                      mappingAthlete.mapped
                        ? 'CHANGE STRAVA ATHLETE MAPPING'
                        : 'MAP STRAVA ATHLETE'
                    }
                    onClose={() => setMappingOpen(false)}
                  >
                    <p>
                      <strong>
                        {mappingAthlete.athlete_name || 'Unknown athlete'}
                      </strong>
                      <br />
                      Athlete ID: {mappingAthlete.athlete_id}
                    </p>
                    <form
                      className="admin-form-grid"
                      onSubmit={(event) => void saveMapping(event)}
                    >
                      <ParticipantLookup
                        id="mapping-participant"
                        value={participantId}
                        participants={participants}
                        onChange={setParticipantId}
                      />
                      <button
                        className="admin-button"
                        type="submit"
                        disabled={mappingBusy !== null}
                      >
                        {mappingBusy
                          ? 'SAVING...'
                          : mappingAthlete.mapped
                            ? 'SAVE CHANGES'
                            : 'SAVE MAPPING'}
                      </button>
                    </form>
                  </PixelDialog>
                )}
              </Panel>
            )}
            {tab === 'activities' && (
              <Panel title="ACTIVITY MONITOR" icon="run.png">
                <div className="admin-subtabs" aria-label="Activities views">
                  <button
                    className={activitySubtab === 'history' ? 'selected' : ''}
                    type="button"
                    onClick={() => setActivitySubtab('history')}
                  >
                    ACTIVITY HISTORY
                  </button>
                  <button
                    className={activitySubtab === 'queue' ? 'selected' : ''}
                    type="button"
                    onClick={() => setActivitySubtab('queue')}
                  >
                    STRAVA LINK IMPORT QUEUE
                  </button>
                  <button
                    className={activitySubtab === 'ocr' ? 'selected' : ''}
                    type="button"
                    onClick={() => setActivitySubtab('ocr')}
                  >
                    OCR SUBMISSIONS
                  </button>
                </div>
                {activitySubtab === 'ocr' ? (
                  <section className="admin-activity-import-review" aria-labelledby="ocr-submissions-title">
                    <div className="admin-toolbar admin-ocr-toolbar">
                      <div>
                        <h3 id="ocr-submissions-title">OCR SUBMISSIONS</h3>
                        <p className="admin-field-hint">Only extracted activity data is retained. Screenshot files are not stored on the server. GOOD and REVIEW remain subject to backend revalidation.</p>
                      </div>
                      <div className="admin-filter-grid">
                        <label>APPROVAL REASON / NOTES<input value={ocrApprovalReason} onChange={(event) => setOcrApprovalReason(event.target.value)} /></label>
                        <button className="admin-button" type="button" disabled={ocrSelection.length === 0 || !session.permissions.includes('activities.write')} onClick={() => void bulkApproveOcr()}>
                          BULK APPROVE ({ocrSelection.length})
                        </button>
                      </div>
                    </div>
                    {ocrImports.length === 0 ? <Status kind="empty">NO OCR SUBMISSIONS</Status> : (
                      <div className="admin-ocr-table" role="table" aria-label="OCR submissions">
                        <div className="admin-ocr-row admin-ocr-head" role="row"><span>SELECT</span><span>PARTICIPANT / NIK</span><span>ACTIVITY</span><span>ACTIVITY DATE</span><span>VALIDATION</span><span>APPROVAL</span><span>ACTIONS</span></div>
                        {ocrImports.map((item) => {
                          const eligible = item.validation_status !== 'DUPLICATE' && item.status !== 'APPROVED' && item.status !== 'REJECTED';
                          return <div className="admin-ocr-row" role="row" key={item.id}>
                            <span><input aria-label={`Select OCR submission ${item.id}`} type="checkbox" checked={ocrSelection.includes(item.id)} disabled={!eligible} onChange={(event) => setOcrSelection((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /></span>
                            <span>{item.nickname || '—'}<br />{item.nik || 'NIK unavailable'}<br />{item.guild || 'No guild'}</span>
                            <span>{String(item.activity.activity_title || 'Running')}<br />{String(item.activity.distance_km || '—')} KM<br />Durasi: {formatOcrDuration(item.activity.duration_seconds)}</span>
                            <span>{item.validation_status || 'PROCESSING'}<br />{item.validation_reasons.join(', ') || '—'}</span>
                            <span>ACTIVITY DATE<br />{formatExtractedActivityDate(item.activity.activity_date)}</span>
                            <span>{ocrReviewStatus(item.status, item.approval_status)}</span>
                            <span className="admin-ocr-actions">{eligible && <button className="admin-button" type="button" onClick={() => void approveOcr(item.id)}>APPROVE</button>}{eligible && <button className="admin-button secondary" type="button" onClick={() => void rejectOcr(item.id)}>REJECT</button>}</span>
                          </div>;
                        })}
                      </div>
                    )}
                  </section>
                ) : activitySubtab === 'queue' ? (
                  <section
                    className="admin-activity-import-review"
                    aria-labelledby="activity-import-review-title"
                  >
                    {activityQueueFeedback && (
                      <Status
                        kind={
                          activityQueueFeedback.kind === 'error'
                            ? 'error'
                            : 'empty'
                        }
                      >
                        {activityQueueFeedback.message}
                      </Status>
                    )}
                    <div className="admin-toolbar">
                      <div>
                        <h3 id="activity-import-review-title">
                          STRAVA ACTIVITY QUEUE
                        </h3>
                        <p className="admin-field-hint">
                          Imports stay FIFO and one item is processed at a time.
                          Extraction details below are the saved report; no screenshot is retained.
                        </p>
                      </div>
                      <div className="admin-filter-grid">
                        <label>
                          SEARCH ACTIVITY OR ATHLETE
                          <input
                            value={activityImportQuery}
                            onChange={(event) =>
                              setActivityImportQuery(event.target.value)
                            }
                          />
                        </label>
                        <label>
                          IMPORT STATUS
                          <select
                            value={activityImportStatus}
                            onChange={(event) =>
                              setActivityImportStatus(event.target.value)
                            }
                          >
                            <option value="QUEUED">QUEUED</option>
                            <option value="PROCESSING">PROCESSING</option>
                            <option value="DELIVERED">DELIVERED</option>
                            <option value="ALREADY_SYNCED">
                              ALREADY SYNCED
                            </option>
                            <option value="PENDING_REVIEW">
                              PENDING REVIEW
                            </option>
                            <option value="FAILED">FAILED</option>
                            <option value="">ALL</option>
                          </select>
                        </label>
                      </div>
                    </div>
                    <div className="admin-import-summary" aria-label="Strava import queue summary">
                      {(['QUEUED', 'PROCESSING', 'DELIVERED', 'FAILED'] as const).map((status) => (
                        <div key={status}>
                          <span>{status}</span>
                          <strong>{activityImportStatusCounts[status] ?? 0}</strong>
                        </div>
                      ))}
                    </div>
                    {activityImports.length === 0 ? (
                      <Status kind="empty">
                        NO ACTIVITY IMPORT SUBMISSIONS
                      </Status>
                    ) : (
                      activityImports.map((item) => {
                        const report = item.extraction_report;
                        const reportDate = report.activity_date || report.start_date_utc;
                        return (
                          <article className="admin-import-card" key={item.id}>
                            <div className="admin-import-card-heading">
                              <div>
                                <strong>{String(report.activity_title || item.source_url || 'STRAVA ACTIVITY')}</strong>
                                <span>{item.nik || item.nickname || 'NIK unavailable'} · submitted {new Date(item.created_at).toLocaleString('id-ID')}</span>
                              </div>
                              <span className={`admin-status ${item.status.toLowerCase()}`}>{item.status}</span>
                            </div>
                            <div className="admin-import-report" aria-label="Extraction report">
                              <div><span>EXTRACTION</span><strong className={report.extracted ? 'is-ready' : 'is-incomplete'}>{report.status}</strong></div>
                              <div><span>ATHLETE</span><strong>{report.athlete_name || item.athlete_name || '—'}</strong><small>ID {report.athlete_id || item.athlete_id || 'PENDING'}</small></div>
                              <div><span>ACTIVITY ID</span><strong>{report.activity_id || item.activity_id || '—'}</strong></div>
                              <div><span>ACTIVITY DATE</span><strong>{reportDate ? formatExtractedActivityDate(String(reportDate).slice(0, 10)) : 'N/A'}</strong></div>
                              <div><span>DISTANCE</span><strong>{report.distance_km ?? '—'} KM</strong></div>
                              <div><span>DURATION</span><strong>{formatOcrDuration(report.duration_seconds)}</strong></div>
                              <div><span>PACE</span><strong>{report.pace_seconds_per_km != null ? `${report.pace_seconds_per_km} sec/km` : '—'}</strong></div>
                              <div><span>ELEVATION</span><strong>{report.elevation_gain_meters != null ? `${report.elevation_gain_meters} m` : '—'}</strong></div>
                            </div>
                            {report.missing_required_fields.length > 0 && <p className="admin-field-hint">Missing required: {report.missing_required_fields.join(', ')}</p>}
                            {item.failure_reason && <p className="admin-import-error">{item.failure_reason}</p>}
                            <div className="admin-import-card-footer">
                              <a href={report.source_url || item.source_url} target="_blank" rel="noreferrer">OPEN STRAVA LINK</a>
                              {session.permissions.includes('activities.write') && item.status === 'FAILED' && (
                                <button className="admin-button" type="button" disabled={activityQueueBusy !== null} onClick={() => void retryActivityImport(item.id)}>
                                  {activityQueueBusy === item.id ? 'QUEUING...' : 'RETRY'}
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })
                    )}
                  </section>
                ) : (
                  <>
                    {session.permissions.includes('activities.write') && (
                      <div className="admin-toolbar">
                        <p className="admin-field-hint">
                          Manual entries are restricted to authorized admins.
                          GPS, offline sync, and STRAVA_SYNC remain supported.
                        </p>
                        <button
                          className="admin-button"
                          type="button"
                          onClick={() => setManualActivityOpen(true)}
                        >
                          ADD ACTIVITY
                        </button>
                      </div>
                    )}
                    {manualActivityOpen && (
                      <PixelDialog
                        title="ADD ADMIN ACTIVITY"
                        onClose={() => setManualActivityOpen(false)}
                      >
                        <form
                          className="admin-form-grid admin-activity-form"
                          onSubmit={(event) => void createManualActivity(event)}
                        >
                          <ParticipantLookup
                            id="manual-participant"
                            value={manualParticipantId}
                            participants={participants}
                            onChange={setManualParticipantId}
                          />
                          <AdminDateTimeFields
                            idPrefix="manual-activity"
                            label="ACTIVITY DATE"
                            date={manualActivityDate}
                            time=""
                            onDateChange={setManualActivityDate}
                            onTimeChange={() => undefined}
                            showTime={false}
                          />
                          <label htmlFor="manual-distance">
                            DISTANCE (KM)
                            <input
                              id="manual-distance"
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={manualDistance}
                              onChange={(event) =>
                                setManualDistance(event.target.value)
                              }
                              required
                            />
                          </label>
                          <label htmlFor="manual-duration">
                            DURATION (MINUTES)
                            <input
                              id="manual-duration"
                              type="number"
                              min="0.1"
                              step="0.1"
                              value={manualDuration}
                              onChange={(event) =>
                                setManualDuration(event.target.value)
                              }
                              required
                            />
                          </label>
                          <div
                            className="admin-activity-preview"
                            aria-live="polite"
                          >
                            <span>PACE PREVIEW</span>
                            <strong>
                              {manualDistance && manualDuration
                                ? formatPace(
                                    (Number(manualDuration) * 60) /
                                      Number(manualDistance),
                                  )
                                : '—'}
                            </strong>
                          </div>
                          <div className="admin-form-actions">
                            <button
                              className="admin-button secondary"
                              type="button"
                              onClick={() => setManualActivityOpen(false)}
                            >
                              CANCEL
                            </button>
                            <button
                              className="admin-button"
                              type="submit"
                              disabled={manualActivityBusy}
                            >
                              {manualActivityBusy
                                ? 'SAVING...'
                                : 'SAVE ACTIVITY'}
                            </button>
                          </div>
                        </form>
                      </PixelDialog>
                    )}
                    <div className="admin-filter-grid">
                      <AdminDateTimeFields
                        idPrefix="activity-start"
                        label="FROM DATE"
                        date={reportStartDate}
                        time=""
                        onDateChange={setReportStartDate}
                        onTimeChange={() => undefined}
                        required={false}
                        showTime={false}
                      />
                      <AdminDateTimeFields
                        idPrefix="activity-end"
                        label="TO DATE"
                        date={reportEndDate}
                        time=""
                        onDateChange={setReportEndDate}
                        onTimeChange={() => undefined}
                        required={false}
                        showTime={false}
                      />
                      <label>
                        SEARCH NIK OR NICKNAME
                        <input
                          value={activityQuery}
                          onChange={(event) =>
                            setActivityQuery(event.target.value)
                          }
                          placeholder="Search participant"
                        />
                      </label>
                      <label>
                        SOURCE
                        <select
                          value={activitySource}
                          onChange={(event) => {
                            setActivitySource(event.target.value);
                            setActivityOffset(0);
                          }}
                        >
                          <option value="">ALL ACTIVITIES</option>
                          <option value="STRAVA_SYNC">STRAVA SYNC</option>
                          <option value="STRAVA_LINK_IMPORT">
                            STRAVA LINK IMPORT
                          </option>
                          <option value="LIVE_RUN">LIVE RUN</option>
                          <option value="MANUAL_LEGACY">MANUAL / LEGACY</option>
                        </select>
                      </label>
                      <label>
                        STATUS
                        <select
                          value={activityStatus}
                          onChange={(event) => {
                            setActivityStatus(event.target.value);
                            setActivityOffset(0);
                          }}
                        >
                          <option value="">ALL STATUSES</option>
                          <option value="accepted">ACCEPTED</option>
                          <option value="invalid">INVALID</option>
                          <option value="duplicate">DUPLICATE</option>
                        </select>
                      </label>
                    </div>
                    {showLegacyActivityRows &&
                      activities.map((activity) => (
                        <div className="admin-row" key={activity.id}>
                          <strong>{activity.distance_km.toFixed(2)} KM</strong>
                          <span>
                            {activity.source_system} · {activity.status}
                          </span>
                          {activity.nik && <span>NIK: {activity.nik}</span>}
                          <span>
                            {new Date(activity.started_at).toLocaleString()}
                          </span>
                          {session.permissions.includes('activities.write') &&
                            activity.status === 'accepted' && (
                              <button
                                className="admin-button danger"
                                type="button"
                                onClick={() =>
                                  void invalidateActivity(activity)
                                }
                              >
                                INVALIDATE
                              </button>
                            )}
                        </div>
                      ))}
                    <div
                      className="admin-table admin-activity-table"
                      role="table"
                      aria-label="Activity monitor"
                    >
                      <div className="admin-table-head" role="row">
                        <span role="columnheader">DATE</span>
                        <span role="columnheader">NIK</span>
                        <span role="columnheader">NICKNAME</span>
                        <span role="columnheader">GUILD</span>
                        <span role="columnheader">KM</span>
                        <span role="columnheader">MINUTES</span>
                        <span role="columnheader">PACE</span>
                        <span role="columnheader">XP</span>
                        <span role="columnheader">SOURCE</span>
                        <span role="columnheader">GAMEPLAY</span>
                        <span role="columnheader">STATUS</span>
                        <span role="columnheader">ACTIONS</span>
                      </div>
                      {activities.map((activity) => (
                        <div
                          className="admin-data-row"
                          role="row"
                          key={activity.id}
                        >
                          <span data-label="DATE" role="cell">
                            {new Date(activity.started_at).toLocaleDateString(
                              'id-ID',
                            )}
                          </span>
                          <span data-label="NIK" role="cell">
                            {activity.nik || '—'}
                          </span>
                          <span data-label="NICKNAME" role="cell">
                            {activity.nickname || '—'}
                          </span>
                          <span data-label="GUILD" role="cell">
                            {activity.guild || '—'}
                          </span>
                          <span data-label="KM" role="cell">
                            {activity.distance_km.toFixed(2)}
                          </span>
                          <span data-label="MINUTES" role="cell">
                            {formatDurationMinutes(activity.duration_seconds)}
                          </span>
                          <span data-label="PACE" role="cell">
                            {formatPace(activity.avg_pace_seconds_per_km)}
                          </span>
                          <span data-label="XP" role="cell">
                            {activity.xp_awarded ?? 0}
                          </span>
                          <span data-label="SOURCE" role="cell">
                            {activity.source_label || activity.source_system}
                          </span>
                          <span data-label="GAMEPLAY" role="cell">
                            {activity.history_only ? 'HISTORY ONLY' : 'GAMEPLAY'}
                          </span>
                          <span
                            data-label="STATUS"
                            role="cell"
                            className="admin-status"
                          >
                            {activity.status.toUpperCase()}
                          </span>
                          <span
                            data-label="ACTIONS"
                            role="cell"
                            className="admin-row-actions"
                          >
                            {session.permissions.includes('activities.write') &&
                              activity.status === 'accepted' && (
                                <button
                                  className="admin-button danger"
                                  type="button"
                                  onClick={() =>
                                    void invalidateActivity(activity)
                                  }
                                >
                                  INVALIDATE
                                </button>
                              )}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div
                      className="admin-pagination"
                      aria-label="Activity pages"
                    >
                      <span>
                        {activityTotal ? activityOffset + 1 : 0}–
                        {Math.min(
                          activityOffset + activities.length,
                          activityTotal,
                        )}{' '}
                        of {activityTotal}
                      </span>
                      <button
                        className="admin-button secondary"
                        type="button"
                        disabled={activityOffset === 0}
                        onClick={() =>
                          setActivityOffset(Math.max(0, activityOffset - 50))
                        }
                      >
                        PREVIOUS
                      </button>
                      <button
                        className="admin-button secondary"
                        type="button"
                        disabled={
                          activityOffset + activities.length >= activityTotal
                        }
                        onClick={() => setActivityOffset(activityOffset + 50)}
                      >
                        NEXT
                      </button>
                    </div>
                  </>
                )}
              </Panel>
            )}
            {tab === 'reports' && (
              <Panel title="STATISTICS AND REPORTS" icon="level.png">
                <div className="admin-filter-grid">
                  <AdminDateTimeFields
                    idPrefix="report-start"
                    label="FROM DATE"
                    date={reportStartDate}
                    time=""
                    onDateChange={setReportStartDate}
                    onTimeChange={() => undefined}
                    required={false}
                    showTime={false}
                  />
                  <AdminDateTimeFields
                    idPrefix="report-end"
                    label="TO DATE"
                    date={reportEndDate}
                    time=""
                    onDateChange={setReportEndDate}
                    onTimeChange={() => undefined}
                    required={false}
                    showTime={false}
                  />
                </div>
                {dashboard && (
                  <div className="admin-kpis">
                    <Kpi
                      label="ACTIVITIES"
                      value={dashboard.total_activities}
                    />
                    <Kpi
                      label="DISTANCE KM"
                      value={dashboard.total_distance_km.toFixed(2)}
                    />
                    <Kpi
                      label="ACTIVE PARTICIPANTS"
                      value={dashboard.active_participants}
                    />
                    <Kpi label="GUILDS" value={dashboard.guild_count} />
                  </div>
                )}
                <Status kind="empty">
                  Report values are calculated from canonical PostgreSQL
                  activity data.
                </Status>
              </Panel>
            )}
            {tab === 'quests' && (
              <Panel title="QUEST AND REWARD CONFIGURATION" icon="quest.png">
                <form
                  className="admin-filter-grid admin-quest-filter"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void load();
                  }}
                >
                  <label htmlFor="quest-search">SEARCH</label>
                  <input
                    id="quest-search"
                    value={questQuery}
                    onChange={(event) => setQuestQuery(event.target.value)}
                    placeholder="Quest name"
                  />
                  <label htmlFor="quest-period-filter">PERIOD</label>
                  <select
                    id="quest-period-filter"
                    value={questPeriodFilter}
                    onChange={(event) =>
                      setQuestPeriodFilter(event.target.value)
                    }
                  >
                    <option value="ALL">ALL</option>
                    <option value="daily">DAILY</option>
                    <option value="weekly">WEEKLY</option>
                    <option value="monthly">MONTHLY</option>
                  </select>
                  <label htmlFor="quest-active-filter">STATUS</label>
                  <select
                    id="quest-active-filter"
                    value={questActiveFilter}
                    onChange={(event) =>
                      setQuestActiveFilter(event.target.value)
                    }
                  >
                    <option value="ALL">ALL</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                  <label htmlFor="quest-archive-filter">ARCHIVE</label>
                  <select
                    id="quest-archive-filter"
                    value={questArchivedFilter}
                    onChange={(event) =>
                      setQuestArchivedFilter(event.target.value)
                    }
                  >
                    <option value="UNARCHIVED">CURRENT</option>
                    <option value="ALL">ALL</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                  <button className="admin-button" type="submit">
                    FILTER
                  </button>
                </form>
                {session.permissions.includes('quests.write') && (
                  <form
                    className="admin-inline-form admin-quest-create"
                    onSubmit={(event) => void createQuest(event)}
                  >
                    <label htmlFor="quest-name">QUEST NAME</label>
                    <input
                      id="quest-name"
                      value={questName}
                      onChange={(event) => setQuestName(event.target.value)}
                      required
                    />
                    <label htmlFor="quest-type">QUEST TYPE</label>
                    <select
                      id="quest-type"
                      value={questType}
                      onChange={(event) => setQuestType(event.target.value)}
                    >
                      {[
                        'DISTANCE',
                        'RUN_COUNT',
                        'TOTAL_RUNS',
                        'RUN_DAYS',
                        'SINGLE_RUN',
                        'DURATION',
                        'XP',
                        'STREAK',
                        'GUILD_DISTANCE',
                      ].map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                    <label htmlFor="quest-target">TARGET</label>
                    <input
                      id="quest-target"
                      type="number"
                      min="0"
                      step="0.001"
                      value={questTarget}
                      onChange={(event) => setQuestTarget(event.target.value)}
                      required
                    />
                    <label htmlFor="quest-unit">UNIT</label>
                    <input
                      id="quest-unit"
                      value={questUnit}
                      onChange={(event) => setQuestUnit(event.target.value)}
                      required
                    />
                    <label htmlFor="quest-reward">REWARD XP</label>
                    <input
                      id="quest-reward"
                      type="number"
                      min="0"
                      value={questRewardXp}
                      onChange={(event) => setQuestRewardXp(event.target.value)}
                      required
                    />
                    <label htmlFor="quest-reward-title">TITLE REWARD</label>
                    <select
                      id="quest-reward-title"
                      value={questRewardTitleId}
                      onChange={(event) => setQuestRewardTitleId(event.target.value)}
                    >
                      <option value="">NO TITLE REWARD</option>
                      {titleCatalog.map((title) => (
                        <option key={title.title_id} value={title.title_id}>
                          {title.name} · {title.unlock_method}
                        </option>
                      ))}
                    </select>
                    <label htmlFor="quest-reward-aura">AURA REWARD</label>
                    <select id="quest-reward-aura" value={questRewardAuraId} onChange={(event) => setQuestRewardAuraId(event.target.value)} disabled={Boolean(questAuraLoadError)}>
                      <option value="">NO AURA REWARD</option>
                      {questAuraCatalog.map((aura) => <option key={aura.id} value={aura.id}>{aura.name} · {aura.slot}</option>)}
                    </select>
                    <small className="admin-field-hint">For quest-only rewards, leave the cosmetic's required level unset in Aura Management.</small>
                    <label htmlFor="quest-period">PERIOD</label>
                    <select
                      id="quest-period"
                      value={questPeriod}
                      onChange={(event) => setQuestPeriod(event.target.value)}
                    >
                      <option value="daily">DAILY</option>
                      <option value="weekly">WEEKLY</option>
                      <option value="monthly">MONTHLY</option>
                    </select>
                    <AdminDateTimeFields
                      idPrefix="quest-start"
                      label="START DATE (OPTIONAL)"
                      date={questStartDate}
                      time="00:00"
                      onDateChange={setQuestStartDate}
                      onTimeChange={() => undefined}
                      required={false}
                      showTime={false}
                    />
                    <AdminDateTimeFields
                      idPrefix="quest-end"
                      label="END DATE (OPTIONAL)"
                      date={questEndDate}
                      time="23:59"
                      onDateChange={setQuestEndDate}
                      onTimeChange={() => undefined}
                      required={false}
                      showTime={false}
                    />
                    <button className="admin-button" type="submit">
                      CREATE QUEST
                    </button>
                  </form>
                )}
                {questAuraLoadError && <Status kind="error">{questAuraLoadError}</Status>}
                {quests.map((quest) => (
                  <div className="admin-row" key={quest.id}>
                    <strong>{quest.name}</strong>
                    <span>
                      {quest.quest_type} · {quest.target_value} {quest.unit}
                    </span>
                    <span>
                      {quest.reward_xp} XP - {quest.period_type}
                      {quest.reward_title_id ? ` · TITLE REWARD` : ''}
                      {quest.reward_aura_id ? ` · AURA: ${questAuraCatalog.find((aura) => aura.id === quest.reward_aura_id)?.name ?? quest.reward_aura_id}` : ''}
                      {quest.starts_at
                        ? ` - ${new Date(quest.starts_at).toLocaleDateString('id-ID')}`
                        : ''}
                    </span>
                    {session.permissions.includes('quests.write') && (
                      <>
                        {questEditingAura === quest.id ? (
                          <div className="admin-quest-reward-edit">
                            <label htmlFor={`quest-aura-${quest.id}`}>AURA REWARD</label>
                            <select id={`quest-aura-${quest.id}`} value={questAuraDraft} onChange={(event) => setQuestAuraDraft(event.target.value)} disabled={questAuraBusy || Boolean(questAuraLoadError)}>
                              <option value="">NO AURA REWARD</option>
                              {questAuraDraft && !questAuraCatalog.some((aura) => aura.id === questAuraDraft) && <option value={questAuraDraft}>{questAuraDraft} (inactive)</option>}
                              {questAuraCatalog.map((aura) => <option key={aura.id} value={aura.id}>{aura.name} · {aura.slot}</option>)}
                            </select>
                            <button className="admin-button" type="button" disabled={questAuraBusy || Boolean(questAuraLoadError)} onClick={() => void saveQuestAura(quest.id)}>SAVE AURA</button>
                            <button className="admin-button secondary" type="button" disabled={questAuraBusy} onClick={() => setQuestEditingAura(null)}>CANCEL</button>
                          </div>
                        ) : (
                          <button className="admin-button secondary" type="button" onClick={() => { setQuestEditingAura(quest.id); setQuestAuraDraft(quest.reward_aura_id ?? ''); }}>SET AURA</button>
                        )}
                        <button
                          className="admin-button"
                          type="button"
                          onClick={() => void toggleQuest(quest)}
                        >
                          {quest.active ? 'DEACTIVATE' : 'REACTIVATE'}
                        </button>
                        <button
                          className="admin-button"
                          type="button"
                          onClick={() => void duplicateQuest(quest)}
                        >
                          DUPLICATE
                        </button>
                        <button
                          className="admin-button danger"
                          type="button"
                          onClick={() => void deleteQuest(quest)}
                        >
                          {quest.archived ? 'DELETE' : 'ARCHIVE / DELETE'}
                        </button>
                      </>
                    )}
                  </div>
                ))}
                <h3>QUEST / ATTENDANCE RECORDS</h3>
                {attendance.slice(0, 20).map((record) => (
                  <div className="admin-row" key={record.id}>
                    <strong>{record.event_name}</strong>
                    <span>{record.nickname || record.participant_id}</span>
                    <span>
                      {new Date(record.checked_in_at).toLocaleString()}
                    </span>
                    <span>
                      BASE {record.base_xp} XP · STREAK {record.streak_count} ·
                      BONUS {record.streak_bonus_xp} XP · TOTAL{' '}
                      {record.total_awarded_xp} XP
                    </span>
                    <span>{record.validation_status}</span>
                  </div>
                ))}
              </Panel>
            )}
            {tab === 'events' && (
              <Panel title="EVENTS AND QR ATTENDANCE" icon="location.png">
                {eventQr && (
                  <div className="admin-qr-preview">
                    <h3>QR PREVIEW: {eventQr.name}</h3>
                    <img
                      src={eventQr.image}
                      alt={`Attendance QR for ${eventQr.name}`}
                    />
                    <button
                      className="admin-button"
                      type="button"
                      onClick={downloadQrPng}
                    >
                      DOWNLOAD QR PNG
                    </button>
                  </div>
                )}
                {session.permissions.includes('events.write') && (
                  <form
                    className="admin-inline-form"
                    onSubmit={(event) => void createEvent(event)}
                  >
                    <label htmlFor="event-name">EVENT NAME</label>
                    <input
                      id="event-name"
                      value={eventName}
                      onChange={(event) => setEventName(event.target.value)}
                      required
                    />
                    <AdminDateTimeFields
                      idPrefix="event-start"
                      label="START"
                      date={eventStartDate}
                      time={eventStartTime}
                      onDateChange={setEventStartDate}
                      onTimeChange={setEventStartTime}
                    />
                    <AdminDateTimeFields
                      idPrefix="event-end"
                      label="END"
                      date={eventEndDate}
                      time={eventEndTime}
                      onDateChange={setEventEndDate}
                      onTimeChange={setEventEndTime}
                    />
                    <label htmlFor="event-reward-xp">BASE REWARD XP</label>
                    <input
                      id="event-reward-xp"
                      type="number"
                      min="0"
                      value={eventRewardXp}
                      onChange={(event) => setEventRewardXp(event.target.value)}
                      required
                    />
                    <button className="admin-button" type="submit">
                      CREATE EVENT + QR
                    </button>
                  </form>
                )}
                {events.map((item) => (
                  <div className="admin-row" key={item.id}>
                    {editingEventId === item.id ? (
                      <form
                        className="admin-inline-form"
                        onSubmit={(event) => void saveEventEdit(event)}
                      >
                        <label htmlFor={`edit-event-name-${item.id}`}>
                          NAME
                        </label>
                        <input
                          id={`edit-event-name-${item.id}`}
                          value={editingEventName}
                          onChange={(event) =>
                            setEditingEventName(event.target.value)
                          }
                          required
                        />
                        <AdminDateTimeFields
                          idPrefix={`edit-event-start-${item.id}`}
                          label="START"
                          date={editingEventStartDate}
                          time={editingEventStartTime}
                          onDateChange={setEditingEventStartDate}
                          onTimeChange={setEditingEventStartTime}
                        />
                        <AdminDateTimeFields
                          idPrefix={`edit-event-end-${item.id}`}
                          label="END"
                          date={editingEventEndDate}
                          time={editingEventEndTime}
                          onDateChange={setEditingEventEndDate}
                          onTimeChange={setEditingEventEndTime}
                        />
                        <label htmlFor={`edit-event-reward-${item.id}`}>
                          BASE REWARD XP
                        </label>
                        <input
                          id={`edit-event-reward-${item.id}`}
                          type="number"
                          min="0"
                          value={editingEventRewardXp}
                          onChange={(event) =>
                            setEditingEventRewardXp(event.target.value)
                          }
                          required
                        />
                        <button className="admin-button" type="submit">
                          SAVE EVENT
                        </button>
                        <button
                          className="admin-button"
                          type="button"
                          onClick={() => setEditingEventId(null)}
                        >
                          CANCEL
                        </button>
                      </form>
                    ) : (
                      <>
                        <strong>{item.name}</strong>
                        <span>
                          {new Date(item.starts_at).toLocaleString('id-ID')}
                        </span>
                        <span>{item.status}</span>
                        <span>{item.base_reward_xp} XP BASE</span>
                        {session.permissions.includes('events.write') && (
                          <>
                            <button
                              className="admin-button"
                              type="button"
                              onClick={() => beginEditEvent(item)}
                            >
                              EDIT
                            </button>
                            <button
                              className="admin-button"
                              type="button"
                              onClick={() => void updateEvent(item)}
                            >
                              {item.status === 'completed' ? 'REOPEN' : 'CLOSE'}
                            </button>
                            <button
                              className="admin-button"
                              type="button"
                              onClick={() => void updateEvent(item, true)}
                            >
                              REGENERATE QR
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </Panel>
            )}
            {tab === 'admin-users' && (
              <Panel title="ADMIN USER MANAGEMENT" icon="lock.png">
                {session.role === 'SUPER_ADMIN' && (
                  <form
                    className="admin-inline-form"
                    onSubmit={(event) => void createAdmin(event)}
                  >
                    <label htmlFor="new-admin-username">USERNAME</label>
                    <input
                      id="new-admin-username"
                      value={newAdminUsername}
                      onChange={(event) =>
                        setNewAdminUsername(event.target.value)
                      }
                      required
                    />
                    <label htmlFor="new-admin-password">
                      TEMPORARY PASSWORD
                    </label>
                    <input
                      id="new-admin-password"
                      type="password"
                      value={newAdminPassword}
                      onChange={(event) =>
                        setNewAdminPassword(event.target.value)
                      }
                      minLength={8}
                      required
                    />
                    <label htmlFor="new-admin-role">ROLE</label>
                    <select
                      id="new-admin-role"
                      value={newAdminRole}
                      onChange={(event) => setNewAdminRole(event.target.value)}
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="VIEWER">VIEWER</option>
                      <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                    </select>
                    <button className="admin-button" type="submit">
                      ADD ADMIN
                    </button>
                  </form>
                )}
                {adminUsers.map((user) => (
                  <div className="admin-row" key={user.id}>
                    <strong>{user.username}</strong>
                    <select
                      value={user.role}
                      disabled={session.role !== 'SUPER_ADMIN'}
                      onChange={(event) =>
                        void updateAdmin(user.id, { role: event.target.value })
                      }
                      aria-label={`Role ${user.username}`}
                    >
                      <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                      <option value="ADMIN">ADMIN</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                    <span>{user.last_login_at || 'Never signed in'}</span>
                    {session.role === 'SUPER_ADMIN' && (
                      <>
                        <button
                          className="admin-button"
                          type="button"
                          onClick={() =>
                            void updateAdmin(user.id, { active: !user.active })
                          }
                        >
                          {user.active ? 'DEACTIVATE' : 'REACTIVATE'}
                        </button>
                        <button
                          className="admin-button"
                          type="button"
                          onClick={() => {
                            const password = window.prompt(
                              'Enter a temporary password (8+ characters):',
                            );
                            if (password)
                              void updateAdmin(user.id, { password });
                          }}
                        >
                          RESET PASSWORD
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </Panel>
            )}
            {tab === 'master-data' && (
              <>
                <div className="admin-subtabs" role="tablist" aria-label="Master data sections">
                  <button
                    type="button"
                    className={masterDataSubtab === 'gameplay' ? 'active' : ''}
                    role="tab"
                    aria-selected={masterDataSubtab === 'gameplay'}
                    onClick={() => setMasterDataSubtab('gameplay')}
                  >
                    GAMEPLAY SETTINGS
                  </button>
                  <button
                    type="button"
                    className={masterDataSubtab === 'catalog' ? 'active' : ''}
                    role="tab"
                    aria-selected={masterDataSubtab === 'catalog'}
                    onClick={() => setMasterDataSubtab('catalog')}
                  >
                    CATALOG
                  </button>
                  {session.role === 'SUPER_ADMIN' && (
                    <button
                      type="button"
                      className={masterDataSubtab === 'advanced' ? 'active' : ''}
                      role="tab"
                      aria-selected={masterDataSubtab === 'advanced'}
                      onClick={() => setMasterDataSubtab('advanced')}
                    >
                      ADVANCED CONFIGURATION
                    </button>
                  )}
                  <button
                    type="button"
                    className={masterDataSubtab === 'seasons' ? 'active' : ''}
                    role="tab"
                    aria-selected={masterDataSubtab === 'seasons'}
                    onClick={() => setMasterDataSubtab('seasons')}
                  >
                    SEASON MANAGEMENT
                  </button>
                </div>
                {masterDataSubtab === 'gameplay' && (
                  <>
                    <div className="admin-subtabs admin-gameplay-subtabs" role="tablist" aria-label="Gameplay settings sections">
                      <button
                        type="button"
                        className={gameplaySubtab === 'settings' ? 'active' : ''}
                        role="tab"
                        aria-selected={gameplaySubtab === 'settings'}
                        onClick={() => setGameplaySubtab('settings')}
                      >
                        GAMEPLAY RULES
                      </button>
                      <button
                        type="button"
                        className={gameplaySubtab === 'character-evolution' ? 'active' : ''}
                        role="tab"
                        aria-selected={gameplaySubtab === 'character-evolution'}
                        onClick={() => setGameplaySubtab('character-evolution')}
                      >
                        CHARACTER EVOLUTION
                      </button>
                    </div>
                    {gameplaySubtab === 'settings' && (
                      <GameplaySettings
                        settings={masterData?.gameplay_settings ?? null}
                        canWrite={session.role === 'SUPER_ADMIN' && session.permissions.includes('config.write')}
                        onSaved={load}
                      />
                    )}
                    {gameplaySubtab === 'character-evolution' && (
                      <CharacterManagement canWrite={session.permissions.includes('character.write')} />
                    )}
                  </>
                )}
                {masterDataSubtab === 'catalog' && <>
                {session.permissions.includes('xp.adjust') && (
                  <Panel title="XP ADJUSTMENT" icon="trophy.png">
                    <form
                      className="admin-form-grid admin-xp-form"
                      onSubmit={(event) => void previewXpAdjustment(event)}
                    >
                      <ParticipantLookup
                        id="xp-participant"
                        value={xpParticipantId}
                        participants={participants}
                        onChange={setXpParticipantId}
                      />
                      <label htmlFor="xp-direction">
                        ADJUSTMENT
                        <select
                          id="xp-direction"
                          value={xpDirection}
                          onChange={(event) =>
                            setXpDirection(
                              event.target.value as 'ADD' | 'DEDUCT',
                            )
                          }
                        >
                          <option value="ADD">ADD XP</option>
                          <option value="DEDUCT">DEDUCT XP</option>
                        </select>
                      </label>
                      <label htmlFor="xp-amount">
                        XP AMOUNT
                        <input
                          id="xp-amount"
                          type="number"
                          min="1"
                          step="1"
                          value={xpAmount}
                          onChange={(event) => setXpAmount(event.target.value)}
                          required
                        />
                      </label>
                      <label htmlFor="xp-reason">
                        REASON
                        <textarea
                          id="xp-reason"
                          value={xpReason}
                          onChange={(event) => setXpReason(event.target.value)}
                          required
                          rows={3}
                        />
                      </label>
                      <button className="admin-button" type="submit">
                        PREVIEW XP
                      </button>
                    </form>
                    {xpPreview && (
                      <div className="admin-actions">
                        <Status kind="empty">
                          {xpPreview.previous_xp} XP → {xpPreview.resulting_xp}{' '}
                          XP · Level {xpPreview.resulting_level}
                        </Status>
                        <button
                          className="admin-button"
                          type="button"
                          onClick={() => void commitXpAdjustment()}
                        >
                          CONFIRM ADJUSTMENT
                        </button>
                      </div>
                    )}
                  </Panel>
                )}
                <Panel title="LEVEL MASTER" icon="level.png">
                  {session.permissions.includes('levels.write') && (
                    <form
                      className="admin-inline-form"
                      onSubmit={(event) => void createLevel(event)}
                    >
                      <label htmlFor="master-level">LEVEL</label>
                      <input
                        id="master-level"
                        type="number"
                        min="1"
                        value={newLevel}
                        onChange={(event) => setNewLevel(event.target.value)}
                        required
                      />
                      <label htmlFor="master-level-name">NAME</label>
                      <input
                        id="master-level-name"
                        value={newLevelName}
                        onChange={(event) =>
                          setNewLevelName(event.target.value)
                        }
                        required
                      />
                      <label htmlFor="master-level-xp">REQUIRED XP</label>
                      <input
                        id="master-level-xp"
                        type="number"
                        min="0"
                        value={newLevelXp}
                        onChange={(event) => setNewLevelXp(event.target.value)}
                        required
                      />
                      <button className="admin-button" type="submit">
                        SAVE LEVEL
                      </button>
                    </form>
                  )}
                  {masterData?.levels.map((item) => (
                    <div className="admin-row" key={item.level}>
                      <strong>
                        LV {item.level} · {item.name}
                      </strong>
                      <span>{item.required_total_xp} XP required</span>
                    </div>
                  ))}
                </Panel>
                <Panel title="RUN MODULE" icon="run.png">
                  <p>
                    Control participant Run features without rebuilding the PWA.
                    Changes are versioned in PostgreSQL and audited.
                  </p>
                  {runFeatureFeedback && (
                    <Status
                      kind={
                        runFeatureFeedback.kind === 'error' ? 'error' : 'empty'
                      }
                    >
                      {runFeatureFeedback.message}
                    </Status>
                  )}
                  {RUN_FEATURES.map((feature) => {
                    const current = masterData?.configurations.find(
                      (item) => item.key === feature.key,
                    );
                    const enabled = configurationEnabled(
                      current?.value,
                      feature.defaultEnabled,
                    );
                    const canManage =
                      session.permissions.includes('config.write');
                    return (
                      <div className="admin-feature-row" key={feature.key}>
                        <div>
                          <strong>{feature.name}</strong>
                          <span>{feature.description}</span>
                        </div>
                        <span
                          className={`admin-status ${enabled ? '' : 'inactive'}`}
                          aria-label={`${feature.name} status`}
                        >
                          {enabled ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                        {canManage ? (
                          <button
                            className="admin-button"
                            type="button"
                            aria-pressed={enabled}
                            disabled={runFeatureBusy !== null}
                            onClick={() => void toggleRunFeature(feature)}
                          >
                            {runFeatureBusy === feature.key
                              ? 'SAVING...'
                              : enabled
                                ? 'DISABLE'
                                : 'ENABLE'}
                          </button>
                        ) : (
                          <span className="admin-status">READ ONLY</span>
                        )}
                      </div>
                    );
                  })}
                </Panel>
                <Panel title="ATTENDANCE REWARD RULES" icon="adventure.png">
                  {session.permissions.includes('attendance.write') && (
                    <form
                      className="admin-inline-form"
                      onSubmit={(event) => void createAttendanceReward(event)}
                    >
                      <label htmlFor="reward-type">TYPE</label>
                      <input
                        id="reward-type"
                        value={newRewardType}
                        onChange={(event) =>
                          setNewRewardType(event.target.value)
                        }
                        required
                      />
                      <label htmlFor="reward-milestone">MILESTONE</label>
                      <input
                        id="reward-milestone"
                        type="number"
                        min="0"
                        value={newRewardMilestone}
                        onChange={(event) =>
                          setNewRewardMilestone(event.target.value)
                        }
                        required
                      />
                      <label htmlFor="reward-xp">XP</label>
                      <input
                        id="reward-xp"
                        type="number"
                        min="0"
                        value={newRewardXp}
                        onChange={(event) => setNewRewardXp(event.target.value)}
                        required
                      />
                      <button className="admin-button" type="submit">
                        SAVE REWARD
                      </button>
                    </form>
                  )}
                  {masterData?.attendance_rewards.map((item) => (
                    <div className="admin-row" key={item.id}>
                      <strong>{item.reward_type}</strong>
                      <span>
                        {item.event_name || 'GLOBAL'} · milestone{' '}
                        {item.milestone}
                      </span>
                      <span>{item.xp_delta} XP</span>
                    </div>
                  ))}
                </Panel>
                </>}
                {masterDataSubtab === 'advanced' && session.role === 'SUPER_ADMIN' && (
                  <Panel title="ADVANCED CONFIGURATION" icon="lock.png">
                    <p>Raw key-value editor untuk SUPER_ADMIN. Gunakan Gameplay Settings untuk aturan yang sudah dipetakan.</p>
                    <form
                      className="admin-inline-form"
                      onSubmit={(event) => void createConfiguration(event)}
                    >
                      <label htmlFor="config-key">KEY</label>
                      <input
                        id="config-key"
                        value={newConfigKey}
                        onChange={(event) => setNewConfigKey(event.target.value)}
                        required
                      />
                      <label htmlFor="config-value">VALUE</label>
                      <input
                        id="config-value"
                        value={newConfigValue}
                        onChange={(event) => setNewConfigValue(event.target.value)}
                        required
                      />
                      <button className="admin-button" type="submit">SAVE CONFIG</button>
                    </form>
                    {masterData?.configurations.map((item) => (
                      <div className="admin-row" key={`${item.key}-${item.version}`}>
                        <strong>{item.key}</strong>
                        <span>{item.value}</span>
                        <span>v{item.version} · {item.data_type}</span>
                      </div>
                    ))}
                  </Panel>
                )}
                {masterDataSubtab === 'seasons' && <SeasonManagement session={session} />}
              </>
            )}
            {tab === 'aura-management' && (
              <AuraManagement
                canWrite={session.permissions.includes('aura.write')}
              />
            )}
            {tab === 'title-management' && (
              <TitleManagement
                canWrite={session.permissions.includes('title.write')}
              />
            )}
            {tab === 'audit' && (
              <Panel title="AUDIT HISTORY" icon="trophy.png">
                {audit.map((item) => (
                  <div className="admin-row" key={item.id}>
                    <strong>{item.action}</strong>
                    <span>
                      {item.entity_type} · {item.result}
                    </span>
                    <span>{new Date(item.occurred_at).toLocaleString()}</span>
                  </div>
                ))}
              </Panel>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

export default function AdminApplication() {
  const [session, setSession] = useState<AdminSessionData | null | undefined>(
    undefined,
  );
  const sessionReadId = useRef(0);
  const loadSession = useCallback(() => {
    const readId = ++sessionReadId.current;
    void api
      .adminMe()
      .then((result) => {
        if (readId === sessionReadId.current)
          setSession(normalizeAdminSession(result.data));
      })
      .catch(() => {
        if (readId === sessionReadId.current) setSession(null);
      });
  }, []);
  useEffect(() => {
    loadSession();
  }, [loadSession]);
  function handleLogin(nextSession: AdminSessionData) {
    sessionReadId.current += 1;
    setSession(nextSession);
  }
  function logout() {
    void api.adminLogout().finally(() => setSession(null));
  }
  if (session === undefined)
    return (
      <div className="admin-center">
        <Status kind="loading">Loading admin session...</Status>
      </div>
    );
  if (session?.must_change_password)
    return (
      <AdminErrorBoundary>
        <AdminPasswordChange session={session} onChanged={loadSession} />
      </AdminErrorBoundary>
    );
  return (
    <AdminErrorBoundary>
      {session ? (
        <AdminConsole session={session} onLogout={logout} />
      ) : (
        <AdminLogin onLogin={handleLogin} />
      )}
    </AdminErrorBoundary>
  );
}
