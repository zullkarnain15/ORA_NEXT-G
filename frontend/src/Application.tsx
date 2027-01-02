/* global HTMLInputElement, HTMLVideoElement, MediaStream */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { api, type StravaVerificationStatus } from './api';
import { syncQueued } from './offlineQueue';
import { ApiError } from './types';
import {
  AppShell,
  Asset,
  LevelBadge,
  Logo,
  Panel,
  PixelButton,
  Stat,
  Status,
} from './ui/Pixel';
import homeCityPromenade from './assets/orathia/environments/home-city-promenade.webp';
import { OrathiaCard, OrathiaCardHeading, OrathiaStat } from './ui/Orathia';
import { QuestMissionCard } from './ui/QuestMissionCard';
import { CharacterRenderer } from './ui/CharacterRenderer';
import { PlayerIdentityHUD } from './ui/PlayerIdentityHUD';
import { WardrobePage } from './WardrobePage';
import type {
  ActivityData,
  CharacterState,
  GuildData,
  LeaderboardData,
  ParticipantData,
  ParticipantStats,
  QuestData,
  RunFeatureFlags,
  NicknameRules,
  TitleState,
} from './types';
import './prototype/prototype.css';
import './styles/orathia-tokens.css';
import './styles/ora-pixel-frame.css';
import './styles/character-system.css';

type Session = {
  participant: ParticipantData;
  nickname_rules: NicknameRules;
  stats: ParticipantStats;
  character?: CharacterState;
  title?: TitleState;
};
type RunFeatureState = {
  flags: RunFeatureFlags | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
};

function useRunFeatures(
  enabled: boolean,
  runModuleOpen: boolean,
): RunFeatureState {
  const [state, setState] = useState<Omit<RunFeatureState, 'refresh'>>({
    flags: null,
    loading: false,
    error: '',
  });
  const refresh = useCallback(async () => {
    if (!enabled) return;
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const result = await api.runFeatures();
      if (!result.data.verified) {
        throw new Error('Run features could not be verified. Try again.');
      }
      setState({ flags: result.data.features, loading: false, error: '' });
    } catch (reason) {
      setState({ flags: null, loading: false, error: messageOf(reason) });
    }
  }, [enabled]);
  useEffect(() => {
    if (!enabled) {
      setState({ flags: null, loading: false, error: '' });
      return undefined;
    }
    void refresh();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('pageshow', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('pageshow', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [enabled, refresh, runModuleOpen]);
  return { ...state, refresh };
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'ORA request failed.';

function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [nik, setNik] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nik.trim() || !/^\d{4}$/.test(pin)) {
      setError('Masukkan NIK dan PIN 4 digit.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.login(nik, pin);
      onLogin((await api.me()).data);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="prototype">
      <main className="login-page">
        <div className="login-box">
          <Logo />
          <span className="badge">RPG - RUN PLAYING GAME</span>
          <Panel title="ENTER ORA" icon="lock.png">
            {error && (
              <p
                ref={errorRef}
                className="status-message"
                data-kind="error"
                role="alert"
                tabIndex={-1}
              >
                {error}
              </p>
            )}
            <form onSubmit={(event) => void submit(event)} noValidate>
              <label htmlFor="nik">NIK</label>
              <input
                id="nik"
                name="nik"
                value={nik}
                onChange={(event) => setNik(event.target.value)}
                autoComplete="username"
                required
                placeholder="NIK peserta"
              />
              <label htmlFor="pin">PIN</label>
              <input
                id="pin"
                name="pin"
                value={pin}
                onChange={(event) =>
                  setPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                }
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                pattern="[0-9]{4}"
                maxLength={4}
                required
                placeholder="4 digit PIN"
              />
              <button className="pixel-button" type="submit" disabled={busy}>
                {busy ? 'CHECKING...' : 'ENTER ORA'}
              </button>
            </form>
            {import.meta.env.DEV && (
              <p className="form-hint">
                Local synthetic account: SYNTHETIC-PARTICIPANT-001 / 1234
              </p>
            )}
          </Panel>
        </div>
      </main>
    </div>
  );
}

function OfflineNotice() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online ? null : (
    <Status kind="offline">
      Offline. Data actions will wait for a connection.
    </Status>
  );
}

function activitySourceLabel(source: string) {
  const labels: Record<string, string> = {
    strava_sync: 'STRAVA SYNC',
    strava_import: 'STRAVA LINK IMPORT',
    gps: 'LIVE RUN',
    offline: 'LIVE RUN',
    manual: 'ADMIN MANUAL',
    legacy: 'LEGACY',
  };
  return labels[source.toLowerCase()] || source.toUpperCase();
}

function activityTypeLabel(activity: ActivityData) {
  return activity.activity_type?.trim().toUpperCase() || 'RUN';
}

function activityStatusLabel(status: string) {
  return status.trim().toUpperCase() || 'UNKNOWN';
}

type ActivityImportUiStatus = 'PROCESSING' | 'SUCCESS' | 'FAILED';

type ActivityImportHistoryItem = Awaited<
  ReturnType<typeof api.activityImportHistory>
>['data']['items'][number];

function activityImportUiStatus(status: string): ActivityImportUiStatus {
  const normalized = status.trim().toUpperCase();
  if (['APPROVED', 'DELIVERED', 'ALREADY_SYNCED'].includes(normalized)) {
    return 'SUCCESS';
  }
  if (['FAILED', 'REJECTED'].includes(normalized)) return 'FAILED';
  return 'PROCESSING';
}

function activityImportIsProcessing(status: string) {
  return ['QUEUED', 'PENDING_REVIEW', 'PROCESSING'].includes(
    status.trim().toUpperCase(),
  );
}

function activityImportUserMessage(
  status: string,
  serverMessage?: string | null,
) {
  const normalized = status.trim().toUpperCase();
  if (['QUEUED', 'PENDING_REVIEW', 'PROCESSING'].includes(normalized)) {
    return 'Your activity has been submitted for verification. You may safely leave this page.';
  }
  if (['APPROVED', 'DELIVERED', 'SUCCESS'].includes(normalized)) {
    return 'Activity successfully imported.';
  }
  if (normalized === 'ALREADY_SYNCED') {
    return 'This activity is already recorded.';
  }
  if (['FAILED', 'REJECTED'].includes(normalized)) {
    return 'Unable to import activity. Please try again later.';
  }
  if (serverMessage) return serverMessage;
  return 'Unable to import activity. Please try again later.';
}

function ActivityImportStatusBadge({
  status,
  showSpinner = false,
}: {
  status: ActivityImportUiStatus;
  showSpinner?: boolean;
}) {
  return (
    <span
      className={`activity-import-result ${status.toLowerCase()}`}
      aria-label={`Import status: ${status}`}
    >
      {showSpinner && status === 'PROCESSING' && (
        <span className="activity-import-spinner" aria-hidden="true" />
      )}
      {status}
    </span>
  );
}

function formatActivityDate(startedAt: string) {
  return new Date(startedAt).toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatExtractedActivityDate(value: unknown) {
  if (typeof value !== 'string' || !value) return '';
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
  if (!Number.isFinite(seconds)) return '—';
  return `${Math.round(seconds / 60)} menit`;
}

function ocrStatusLabel(status: string) {
  if (status === 'PENDING_REVIEW') return 'SUBMITTED';
  if (status === 'READY') return 'OCR READY';
  return status;
}

function ocrUserMessage(status: string) {
  switch (status) {
    case 'PENDING_REVIEW':
    case 'SUBMITTED':
      return 'Menunggu persetujuan penyelenggara.';
    case 'PROCESSING':
      return 'Screenshot sedang diproses.';
    case 'READY':
      return 'Hasil OCR siap dikirim untuk persetujuan.';
    case 'APPROVED':
      return 'Aktivitas sudah disetujui penyelenggara.';
    case 'REJECTED':
      return 'Submission ditolak penyelenggara.';
    case 'DUPLICATE':
      return 'Screenshot terdeteksi sebagai aktivitas duplicate.';
    default:
      return 'Status submission diperbarui.';
  }
}

function formatActivityDuration(seconds: number) {
  return `${Math.round(seconds / 60)} MIN`;
}

function formatActivityPace(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds)) return '—';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.round(seconds % 60)
    .toString()
    .padStart(2, '0');
  return `${minutes}:${remainder} / KM`;
}

function UnifiedActivityHistory({
  activities,
  loading,
  error,
  className = '',
}: {
  activities: ActivityData[];
  loading: boolean;
  error: string;
  className?: string;
}) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const filtered = activities.filter((activity) => {
    const statusMatches =
      statusFilter === 'ALL' || activity.status.toUpperCase() === statusFilter;
    return statusMatches;
  });
  return (
    <Panel title="ADVENTURE LOG" icon="adventure.png" className={className}>
      <p className="form-hint">
        Unified activity history from Live Run, Strava, imports, and legacy
        records.
      </p>
      <div className="activity-history-filters">
        <span className="activity-history-source-label">All Sources</span>
        <label htmlFor="activity-history-status">
          STATUS
          <select
            id="activity-history-status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="ALL">ALL STATUSES</option>
            {[
              ...new Set(
                activities.map((activity) => activity.status.toUpperCase()),
              ),
            ].map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="activity-history-count" aria-live="polite">
        {filtered.length} OF {activities.length} ACTIVITIES
      </p>
      {loading ? (
        <Status kind="loading">Loading adventure history...</Status>
      ) : error ? (
        <Status kind="error">Unable to load adventure history.</Status>
      ) : filtered.length === 0 ? (
        <Status kind="empty">NO ADVENTURE YET</Status>
      ) : (
        <div className="activity-history-list" role="list">
          {filtered.map((activity) => (
            <article
              className="activity-history-entry"
              key={activity.id}
              role="listitem"
            >
              <div className="activity-history-heading">
                <strong>{activityTypeLabel(activity)}</strong>
                <span>{activitySourceLabel(activity.source_system)}</span>
                <span className="activity-history-status">
                  {activityStatusLabel(activity.status)}
                </span>
                {activity.history_only && (
                  <span className="activity-history-eligibility">HISTORY ONLY</span>
                )}
              </div>
              <dl className="activity-history-metrics">
                <div>
                  <dt>DATE</dt>
                  <dd>{formatActivityDate(activity.started_at)}</dd>
                </div>
                <div>
                  <dt>DISTANCE</dt>
                  <dd>{activity.distance_km.toFixed(2)} KM</dd>
                </div>
                <div>
                  <dt>DURATION</dt>
                  <dd>{formatActivityDuration(activity.duration_seconds)}</dd>
                </div>
                <div>
                  <dt>PACE</dt>
                  <dd>
                    {formatActivityPace(activity.avg_pace_seconds_per_km)}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </Panel>
  );
}

function attendanceResultMessage(status: string) {
  switch (status) {
    case 'SUCCESS':
      return 'Attendance Successful.';
    case 'ALREADY_CHECKED_IN':
      return 'Already Attended.';
    case 'INVALID_QR':
      return 'Invalid QR Code.';
    case 'EVENT_INACTIVE':
    case 'EVENT_NOT_STARTED':
    case 'EVENT_CLOSED':
      return 'Event Not Active.';
    default:
      return 'Connection Failed.';
  }
}

function attendanceErrorMessage(error: unknown) {
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number(error.status)
      : null;
  if (status === 403) return 'Attendance Disabled.';
  if (status === 0) return 'Connection Failed.';
  return 'Connection Failed.';
}

function AttendanceCard() {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const submitBusyRef = useRef(false);
  const submitAttendance = useCallback(async (qrToken: string) => {
    if (submitBusyRef.current) return;
    submitBusyRef.current = true;
    setBusy(true);
    setScannerOpen(false);
    setFeedback(null);
    try {
      const result = await api.attendance(qrToken);
      const message = attendanceResultMessage(result.data.status);
      setFeedback({
        kind: result.data.status === 'SUCCESS' ? 'success' : 'error',
        message,
      });
    } catch (reason) {
      setFeedback({ kind: 'error', message: attendanceErrorMessage(reason) });
    } finally {
      submitBusyRef.current = false;
      setBusy(false);
    }
  }, []);
  return (
    <Panel
      title="EVENT ATTENDANCE"
      icon="location.png"
      className="feature-card attendance-card orathia-attendance-card ora-pixel-frame"
      frameContent
      frameArtworkClassName="orathia-attendance-artwork"
    >
      <div className="orathia-attendance-content">
        <p>SCAN EVENT QR - CLAIM YOUR XP</p>
        <p className="form-hint">
          Check in at an ORA event to claim your reward.
        </p>
      </div>
      {feedback && (
        <Status kind={feedback.kind === 'error' ? 'error' : 'empty'}>
          {feedback.message}
        </Status>
      )}
      {scannerOpen ? (
        <QrScanner
          active
          onDetected={(value) => void submitAttendance(value)}
          onClose={() => setScannerOpen(false)}
          onError={(message) => setFeedback({ kind: 'error', message })}
        />
      ) : (
        <PixelButton
          disabled={busy}
          onClick={() => {
            setFeedback(null);
            setScannerOpen(true);
          }}
        >
          {busy ? 'CHECKING...' : 'OPEN QR SCANNER'}
        </PixelButton>
      )}
    </Panel>
  );
}

function Home({
  session,
  featureState,
}: {
  session: Session;
  featureState: RunFeatureState;
}) {
  const { participant, stats, title } = session;
  const [latest, setLatest] = useState<ActivityData | null>(null);
  const [quests, setQuests] = useState<QuestData[]>([]);
  useEffect(() => {
    void Promise.all([api.activities(1), api.quests()]).then(
      ([activities, questResult]) => {
        setLatest(activities.data.activities[0] || null);
        setQuests(questResult.data.quests);
      },
    );
  }, []);
  const progress = stats.next_level_xp
    ? Math.min(100, (stats.total_xp / stats.next_level_xp) * 100)
    : 100;
  return (
    <div className="orathia-home">
      <OrathiaCard className="orathia-hero-card">
        <div className="orathia-hero-copy">
          <PlayerIdentityHUD
            participant={participant}
            stats={stats}
            title={title}
            evolutionId={session.character?.current.id}
          />
        </div>
        <div className="orathia-promenade" aria-hidden="true">
          <img src={homeCityPromenade} alt="" />
          <CharacterRenderer
            className="orathia-phaser"
            character={session.character?.current}
            label="Current ORA character"
            animation="IDLE"
            aura={session.character?.primary_aura ?? session.character?.equipped_aura}
            secondaryAura={session.character?.secondary_aura}
            headEffect={session.character?.head_accessory ?? session.character?.equipped_head_effect}
            wings={session.character?.wings ?? session.character?.equipped_wings}
          />
        </div>
      </OrathiaCard>
      <OrathiaCard className="orathia-level-card">
        <OrathiaCardHeading>LEVEL PROGRESS</OrathiaCardHeading>
        <LevelBadge>
          LEVEL {stats.current_level} · {stats.current_level_name}
        </LevelBadge>
        <div
          className="orathia-xp-track"
          role="progressbar"
          aria-label="Progress to next level"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <p className="orathia-xp-value">
          {stats.total_xp} XP
          {stats.next_level_xp
            ? ` / ${stats.next_level_xp} XP`
            : ' · MAX LEVEL'}
        </p>
      </OrathiaCard>
      {stats.season && (
        <div className="orathia-season-strip" aria-label="Current season summary">
          <span className="eyebrow">SEASON {stats.season.season_number}</span>
          <strong>{stats.season.name}</strong>
          <span>{stats.season.season_xp} XP</span>
          <span>RANK {stats.season.rank ? `#${stats.season.rank}` : '—'}</span>
        </div>
      )}
      <div className="orathia-stat-grid">
        <OrathiaStat
          label="ACTIVITIES"
          value={String(stats.total_activities)}
          className="orathia-stat--activities"
        />
        <OrathiaStat
          label="DISTANCE"
          value={`${stats.total_distance_km.toFixed(1)} KM`}
          className="orathia-stat--distance"
        />
        <OrathiaStat
          label="TIME"
          value={`${Math.round(stats.total_duration_seconds / 60)} MIN`}
          className="orathia-stat--time"
        />
      </div>
      {featureState.flags?.ATTENDANCE_ENABLED === true && <AttendanceCard />}
      <Panel
        title="LATEST ADVENTURE"
        icon="adventure.png"
        className="orathia-support-panel ora-pixel-frame"
        frameContent
      >
        {latest ? (
          <div className="activity-row">
            <strong>{latest.distance_km.toFixed(2)} KM</strong>
            <span>{Math.round(latest.duration_seconds / 60)} MIN</span>
          </div>
        ) : (
          <Status kind="empty">NO ADVENTURE YET</Status>
        )}
      </Panel>
      <Panel
        title="QUEST BOARD"
        icon="quest.png"
        className="orathia-support-panel ora-pixel-frame"
        frameContent
      >
        <p>
          {quests.length} active mission{quests.length === 1 ? '' : 's'}.
        </p>
        <Link className="pixel-button secondary" to="/quest">
          VIEW QUESTS
        </Link>
      </Panel>
      <OfflineNotice />
    </div>
  );
}

function QuestPage({ onSession }: { onSession: (session: Session) => void }) {
  const [quests, setQuests] = useState<QuestData[]>([]);
  const [period, setPeriod] = useState('ALL');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const load = async () => {
    try {
      const result = await api.quests();
      setQuests(result.data.quests);
      setError('');
      return true;
    } catch (reason) {
      setError(messageOf(reason));
      return false;
    }
  };
  useEffect(() => {
    void load();
  }, []);
  async function claim(id: string) {
    if (busy) return;
    setBusy(id);
    setError('');
    setMessage('');
    try {
      const result = await api.claimQuest(id);
      setMessage(`${result.data.status}: ${result.data.xp_awarded} XP`);
      setError('');

      // The claim response is authoritative. Session refresh keeps XP current,
      // but must not turn a completed claim into a false Quest error.
      try {
        onSession((await api.me()).data);
      } catch {
        // Keep the claim success visible; the next page visit refreshes session data.
      }
      if (!(await load())) {
        setError(
          'Reward claimed, but the Quest Board could not refresh. Try again.',
        );
      }
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="quest-page">
      <header className="quest-board-banner">
        <h1>QUEST BOARD</h1>
      </header>
      {error && <Status kind="error">{error}</Status>}
      {message && <Status kind="empty">{message}</Status>}
      <div
        className="tab-row quest-period-filters"
        role="tablist"
        aria-label="Quest periods"
      >
        {['ALL', 'DAILY', 'WEEKLY', 'MONTHLY'].map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            className={period === value ? 'active' : ''}
            aria-selected={period === value}
            onClick={() => setPeriod(value)}
          >
            {value}
          </button>
        ))}
      </div>
      {quests.length === 0 && !error && (
        <Status kind="loading">Loading quests...</Status>
      )}
      <div className="quest-mission-list">
        {quests
          .filter(
            (quest) =>
              period === 'ALL' || quest.period_type?.toUpperCase() === period,
          )
          .map((quest) => (
            <QuestMissionCard
              key={quest.id}
              quest={quest}
              busy={busy === quest.id}
              onClaim={() => void claim(quest.id)}
            />
          ))}
      </div>
      {quests.length > 0 &&
        quests.filter(
          (quest) =>
            period === 'ALL' || quest.period_type?.toUpperCase() === period,
        ).length === 0 && (
          <Status kind="empty">No quests in this period.</Status>
        )}
    </div>
  );
}

function QrScanner({
  active,
  onDetected,
  onClose,
  onError,
}: {
  active: boolean;
  onDetected: (value: string) => void;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const scanActiveRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  const onErrorRef = useRef(onError);
  const [scanning, setScanning] = useState(false);
  useEffect(() => {
    onDetectedRef.current = onDetected;
    onErrorRef.current = onError;
  }, [onDetected, onError]);
  const stop = useCallback(() => {
    scanActiveRef.current = false;
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);
  useEffect(() => {
    if (!active) {
      stop();
      return undefined;
    }
    let disposed = false;
    const Detector = (
      window as typeof window & {
        BarcodeDetector?: new () => {
          detect(
            source: HTMLVideoElement,
          ): Promise<Array<{ rawValue: string }>>;
        };
      }
    ).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      onErrorRef.current('QR camera unavailable.');
      return undefined;
    }
    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (disposed || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        videoRef.current.srcObject = streamRef.current;
        await videoRef.current.play();
        if (disposed) return;
        setScanning(true);
        scanActiveRef.current = true;
        const detector = new Detector();
        const scan = async () => {
          if (!scanActiveRef.current || !videoRef.current) return;
          try {
            const results = await detector.detect(videoRef.current);
            const value = results[0]?.rawValue?.trim();
            if (value) {
              stop();
              onDetectedRef.current(value);
              return;
            }
            scanTimerRef.current = window.setTimeout(() => void scan(), 250);
          } catch {
            stop();
            onErrorRef.current('QR scanner unavailable.');
          }
        };
        void scan();
      } catch {
        stop();
        onErrorRef.current('Camera Permission Denied.');
      }
    };
    void start();
    return () => {
      disposed = true;
      stop();
    };
  }, [active, stop]);
  if (!active) return null;
  return (
    <div className="qr-scanner">
      <div className="qr-scanner-heading">
        <strong>SCAN EVENT QR</strong>
        <button
          className="qr-close"
          type="button"
          aria-label="Close attendance scanner"
          onClick={() => {
            stop();
            onClose();
          }}
        >
          X
        </button>
      </div>
      <p className="qr-guide">
        Align the event QR inside the frame. Camera stays on this screen only.
      </p>
      {!scanning && <Status kind="loading">Starting camera...</Status>}
      <video
        ref={videoRef}
        className={scanning ? 'qr-video' : 'qr-video hidden'}
        muted
        playsInline
        aria-label="QR event camera preview"
      />
    </div>
  );
}

function RunPage({ featureState }: { featureState: RunFeatureState }) {
  const [queued, setQueued] = useState(0);
  const [runState, setRunState] = useState<
    'idle' | 'running' | 'paused' | 'finished'
  >('idle');
  const [runSeconds, setRunSeconds] = useState(0);
  const [showActivityImport, setShowActivityImport] = useState(false);
  const [activityImportUrl, setActivityImportUrl] = useState('');
  const [activityImportMessage, setActivityImportMessage] = useState('');
  const [activityImportResult, setActivityImportResult] =
    useState<ActivityImportUiStatus | null>(null);
  const [activityImportSubmitting, setActivityImportSubmitting] =
    useState(false);
  const [stravaVerification, setStravaVerification] =
    useState<StravaVerificationStatus | null>(null);
  const [activityImportHistory, setActivityImportHistory] = useState<
    Awaited<ReturnType<typeof api.activityImportHistory>>['data']['items']
  >([]);
  const [ocrHistory, setOcrHistory] = useState<
    Awaited<ReturnType<typeof api.ocrImportHistory>>['data']['items']
  >([]);
  const [ocrQuota, setOcrQuota] = useState({ limit: 2, used: 0, remaining: 2 });
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrMessage, setOcrMessage] = useState('');
  const [ocrSelectedFile, setOcrSelectedFile] = useState<File | null>(null);
  const ocrFileInputRef = useRef<HTMLInputElement>(null);
  const featureFlags = featureState.flags;
  const activityImportEnabled = featureFlags?.ACTIVITY_IMPORT_ENABLED === true;
  const ocrEnabled = featureFlags?.OCR_SUBMISSION_ENABLED === true;
  const applyActivityImportHistory = useCallback(
    (items: ActivityImportHistoryItem[]) => {
      setActivityImportHistory(items);
      const latest = items[0];
      if (!latest) {
        setActivityImportResult(null);
        return;
      }
      const processing = activityImportIsProcessing(latest.status);
      setActivityImportResult((current) => {
        if (current === null && !processing) return current;
        return activityImportUiStatus(latest.status);
      });
    },
    [],
  );
  const refreshActivityImportHistory = useCallback(async () => {
    if (!activityImportEnabled) {
      setActivityImportHistory([]);
      return;
    }
    try {
      const result = await api.activityImportHistory();
      applyActivityImportHistory(result.data.items);
    } catch {
      // Keep the last known submission state when a background refresh fails.
    }
  }, [activityImportEnabled, applyActivityImportHistory]);
  const refreshOcrHistory = useCallback(async () => {
    if (!ocrEnabled) {
      setOcrHistory([]);
      setOcrQuota({ limit: 2, used: 0, remaining: 2 });
      return;
    }
    try {
      const result = await api.ocrImportHistory();
      setOcrHistory(result.data.items);
      setOcrQuota(result.data.quota);
    } catch {
      // The Run page remains usable if OCR is not configured locally.
    }
  }, [ocrEnabled]);
  useEffect(() => {
    if (!featureFlags) return undefined;
    if (activityImportEnabled) {
      void api.stravaVerificationStatus().then((result) => {
        setStravaVerification(result.data);
      }).catch(() => undefined);
    }
    void refreshActivityImportHistory();
    void refreshOcrHistory();
    void syncQueued()
      .then((result) => setQueued(result.remaining))
      .catch(() => undefined);
    if (!activityImportEnabled) return undefined;
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshActivityImportHistory();
      }
    };
    window.addEventListener('pageshow', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('pageshow', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [activityImportEnabled, featureFlags, refreshActivityImportHistory, refreshOcrHistory]);
  useEffect(() => {
    if (!activityImportEnabled) return undefined;
    if (
      !activityImportHistory.some((item) =>
        activityImportIsProcessing(item.status),
      )
    ) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      void refreshActivityImportHistory();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [
    activityImportEnabled,
    activityImportHistory,
    refreshActivityImportHistory,
  ]);
  useEffect(() => {
    if (!ocrEnabled || !ocrHistory.some((item) => item.processing_status === 'QUEUED' || item.processing_status === 'PROCESSING')) return undefined;
    const timer = window.setInterval(() => void refreshOcrHistory(), 3000);
    return () => window.clearInterval(timer);
  }, [ocrEnabled, ocrHistory, refreshOcrHistory]);
  useEffect(() => {
    if (runState !== 'running') return undefined;
    const timer = window.setInterval(
      () => setRunSeconds((value) => value + 1),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [runState]);
  async function submitActivityImport() {
    setShowActivityImport(true);
    setActivityImportSubmitting(true);
    setActivityImportMessage('');
    setActivityImportResult(null);
    try {
      if (!activityImportUrl.trim()) {
        setActivityImportSubmitting(false);
        setActivityImportResult('FAILED');
        setActivityImportMessage('Please enter a valid Strava activity link.');
        return;
      }
      const result = await api.activityImportSubmit(activityImportUrl.trim());
      setActivityImportSubmitting(false);
      setActivityImportResult(activityImportUiStatus(result.data.status));
      setActivityImportUrl('');
      try {
        const history = await api.activityImportHistory();
        applyActivityImportHistory(history.data.items);
      } catch {
        // The accepted submission remains visible until the next refresh.
      }
    } catch (reason) {
      setActivityImportResult('FAILED');
      setActivityImportSubmitting(false);
      setActivityImportMessage(
        reason instanceof ApiError && reason.status === 422
          ? 'Please enter a valid Strava activity link.'
          : reason instanceof ApiError && reason.status === 403
            ? 'Verify your Strava account in the You menu before importing activities.'
          : 'Unable to import activity. Please try again later.',
      );
    }
  }
  async function submitOcrScreenshot() {
    if (!ocrSelectedFile) return;
    setOcrBusy(true);
    setOcrMessage('');
    try {
      await api.ocrImportUpload(ocrSelectedFile);
      setOcrSelectedFile(null);
      if (ocrFileInputRef.current) ocrFileInputRef.current.value = '';
      await refreshOcrHistory();
      setOcrMessage('');
    } catch (reason) {
      setOcrMessage(
        reason instanceof Error ? reason.message : 'Unable to process screenshot.',
      );
    } finally {
      setOcrBusy(false);
    }
  }
  async function confirmOcrScreenshot(id: string) {
    setOcrBusy(true);
    setOcrMessage('');
    try {
      await api.ocrImportConfirm(id);
      await refreshOcrHistory();
    } catch (reason) {
      setOcrMessage(
        reason instanceof Error ? reason.message : 'Unable to confirm screenshot.',
      );
    } finally {
      setOcrBusy(false);
    }
  }
  const liveRunActive =
    featureFlags?.LIVE_RUN_ENABLED === true ||
    runState === 'running' ||
    runState === 'paused';
  const activeCardCount = featureFlags
    ? Number(liveRunActive) + Number(featureFlags.ACTIVITY_IMPORT_ENABLED) + Number(ocrEnabled)
    : 0;
  const latestSubmission = activityImportHistory[0];
  const latestSubmissionStatus = latestSubmission
    ? activityImportUiStatus(latestSubmission.status)
    : null;
  return (
    <div className="run-page">
      <header className="run-page-header">
        <h1>RUN ADVENTURE</h1>
        <p>STRAVA ACTIVITY IMPORT</p>
      </header>
      {!featureState.flags && featureState.loading && (
        <Status kind="loading">Checking Run module features...</Status>
      )}
      {!featureState.flags && !featureState.loading && (
        <Status kind="error">
          {featureState.error || 'Run module features could not be verified.'}{' '}
          <button
            className="pixel-button secondary"
            type="button"
            onClick={() => void featureState.refresh()}
          >
            RETRY
          </button>
        </Status>
      )}
      {featureFlags && (
        <>
          {liveRunActive && (
            <Panel
              title="LIVE RUN"
              icon="run.png"
              className="run-feature-panel run-live-panel ora-pixel-frame"
              frameContent
            >
              <div className="live-run-metric">
                {String(Math.floor(runSeconds / 60)).padStart(2, '0')}:
                {String(runSeconds % 60).padStart(2, '0')}
              </div>
              <p className="form-hint">
                Use the live run controls with supported GPS. Offline GPS
                activity sync remains available when the connection returns.
              </p>
              <div className="action-row">
                {runState === 'idle' || runState === 'finished' ? (
                  <PixelButton
                    onClick={() => {
                      setRunSeconds(0);
                      setRunState('running');
                    }}
                  >
                    START ADVENTURE
                  </PixelButton>
                ) : runState === 'running' ? (
                  <PixelButton secondary onClick={() => setRunState('paused')}>
                    PAUSE
                  </PixelButton>
                ) : (
                  <PixelButton onClick={() => setRunState('running')}>
                    RESUME
                  </PixelButton>
                )}
                {(runState === 'running' || runState === 'paused') && (
                  <PixelButton
                    secondary
                    onClick={() => setRunState('finished')}
                  >
                    FINISH
                  </PixelButton>
                )}
              </div>
            </Panel>
          )}
          {featureFlags.ACTIVITY_IMPORT_ENABLED && (
            <Panel
              title="STRAVA ACTIVITY IMPORT"
              icon="adventure.png"
              className="run-feature-panel run-import-panel ora-pixel-frame"
              frameContent
              frameArtworkClassName="run-import-artwork"
            >
              {stravaVerification && stravaVerification.status !== 'VERIFIED' && (
                <Status kind={stravaVerification.status === 'PENDING' ? 'loading' : 'empty'}>
                  {stravaVerification.status === 'PENDING'
                    ? 'Strava account verification is waiting for admin approval.'
                    : 'Connect and verify your Strava account from the You menu before submitting an activity.'}
                </Status>
              )}
              <label htmlFor="strava-activity-link">STRAVA ACTIVITY LINK</label>
              <input
                id="strava-activity-link"
                value={activityImportUrl}
                onChange={(event) => setActivityImportUrl(event.target.value)}
                placeholder="https://strava.app.link/..."
                inputMode="url"
                autoComplete="off"
                aria-describedby="strava-activity-link-hint"
              />
              <p className="form-hint" id="strava-activity-link-hint">
                Paste the link copied from the Strava activity share action.
              </p>
              <PixelButton
                secondary
                onClick={() => void submitActivityImport()}
                disabled={activityImportSubmitting}
              >
                {activityImportSubmitting && (
                  <span
                    className="activity-import-spinner"
                    aria-hidden="true"
                  />
                )}
                {activityImportSubmitting ? 'SUBMITTING...' : 'SUBMIT ACTIVITY'}
              </PixelButton>
              {activityImportResult && (
                <p role="status">
                  <ActivityImportStatusBadge
                    status={activityImportResult}
                    showSpinner={activityImportSubmitting}
                  />
                  <span className="activity-import-user-message">
                    {activityImportUserMessage(activityImportResult)}
                  </span>
                </p>
              )}
              {showActivityImport && activityImportMessage && (
                <Status kind="empty">{activityImportMessage}</Status>
              )}
            </Panel>
          )}
          {ocrEnabled && (
            <Panel
              title="SCREENSHOT IMPORT"
              icon="run.png"
              className="run-feature-panel run-ocr-panel ora-pixel-frame"
              frameContent
            >
              {ocrBusy && (
                <div className="ocr-upload-feedback" role="status" aria-live="polite" aria-atomic="true">
                  <span className="activity-import-spinner" aria-hidden="true" />
                  MEMPROSES SCREENSHOT...
                </div>
              )}
              <div className="ocr-quota" role="status">
                DAILY SUBMISSIONS: {ocrQuota.remaining} / {ocrQuota.limit} REMAINING
              </div>
              <label htmlFor="ocr-screenshot">ACTIVITY SCREENSHOT</label>
              <input
                ref={ocrFileInputRef}
                id="ocr-screenshot"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  setOcrSelectedFile(event.target.files?.[0] ?? null);
                  setOcrMessage('');
                }}
                disabled={ocrBusy || ocrQuota.remaining === 0}
              />
              {ocrSelectedFile && (
                <div className="ocr-selected-file" role="status" aria-live="polite">
                  <span>READY TO SUBMIT</span>
                  <strong>{ocrSelectedFile.name}</strong>
                </div>
              )}
              {ocrSelectedFile && (
                <PixelButton
                  onClick={() => void submitOcrScreenshot()}
                  disabled={ocrBusy || ocrQuota.remaining === 0}
                >
                  {ocrBusy ? 'PROCESSING...' : 'SUBMIT SCREENSHOT'}
                </PixelButton>
              )}
              {ocrMessage && <p className="activity-import-user-message" role="status">{ocrMessage}</p>}
              {ocrHistory[0] && (
                <div className="ocr-latest" role="status">
                  <strong>{ocrStatusLabel(ocrHistory[0].status)}</strong>
                  <span>{ocrUserMessage(ocrHistory[0].status)}</span>
                  {Boolean(ocrHistory[0].activity.activity_title) && <span>{String(ocrHistory[0].activity.activity_title)}</span>}
                  {Boolean(ocrHistory[0].activity.activity_date) && <span>Tanggal aktivitas: {formatExtractedActivityDate(ocrHistory[0].activity.activity_date)}</span>}
                  {Boolean(ocrHistory[0].activity.distance_km) && <span>{String(ocrHistory[0].activity.distance_km)} KM · Durasi: {formatOcrDuration(ocrHistory[0].activity.duration_seconds)}</span>}
                  {ocrHistory[0].status !== 'DUPLICATE' && ocrHistory[0].validation_reasons.length > 0 && <span>{ocrHistory[0].validation_reasons.join(', ')}</span>}
                  {ocrHistory[0].failure_reason && <span>{ocrHistory[0].failure_reason}</span>}
                  {ocrHistory[0].status === 'READY' && (
                    <PixelButton onClick={() => void confirmOcrScreenshot(ocrHistory[0].id)} disabled={ocrBusy}>
                      CONFIRM SUBMISSION
                    </PixelButton>
                  )}
                  {ocrHistory[0].status === 'APPROVED' && featureFlags.ACTIVITY_HISTORY_ENABLED && (
                    <Link className="pixel-button secondary" to="/profile#adventure-log">VIEW ACTIVITY</Link>
                  )}
                </div>
              )}
            </Panel>
          )}
          {featureFlags.ACTIVITY_IMPORT_ENABLED && (
            <Panel
              title="LATEST SUBMISSION"
              icon="adventure.png"
              className="run-feature-panel run-latest-panel ora-pixel-frame"
              frameContent
              frameArtworkClassName="run-latest-artwork"
            >
              {activityImportHistory.length === 0 ? (
                <Status kind="empty">NO IMPORT SUBMISSIONS</Status>
              ) : (
                <div className="activity-import-latest">
                  <div className="activity-import-latest-header">
                    <strong>
                      {latestSubmissionStatus === 'PROCESSING'
                        ? 'Awaiting Verification'
                        : String(
                            latestSubmission?.activity.activity_title ||
                              latestSubmission?.source_url,
                          )}
                    </strong>
                    <ActivityImportStatusBadge
                      status={latestSubmissionStatus || 'PROCESSING'}
                    />
                  </div>
                  <p className="activity-import-user-message">
                    {activityImportUserMessage(
                      latestSubmission?.status || 'PROCESSING',
                      latestSubmission?.user_message,
                    )}
                  </p>
                </div>
              )}
              {featureFlags.ACTIVITY_HISTORY_ENABLED && (
                <Link
                  className="pixel-button secondary"
                  to="/profile#adventure-log"
                >
                  VIEW ACTIVITY
                </Link>
              )}
            </Panel>
          )}
          {activeCardCount === 0 && (
            <Status kind="empty">
              Run module features are currently inactive. Please check back
              later.
            </Status>
          )}
        </>
      )}
      {queued > 0 && (
        <Status kind="offline">
          {queued} activity waiting for connection.
        </Status>
      )}
    </div>
  );
}

function StravaAccountCard() {
  const [verification, setVerification] = useState<StravaVerificationStatus | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    try {
      setVerification((await api.stravaVerificationStatus()).data);
    } catch (reason) {
      setError(messageOf(reason));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!url.trim()) {
      setError('Paste a Strava activity link to verify your account.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api.submitStravaVerification(url.trim());
      setVerification(result.data);
      setUrl('');
      setMessage(
        result.data.status === 'PENDING'
          ? 'Verification submitted. Please wait for organizer approval.'
          : 'Strava account status updated.',
      );
    } catch (reason) {
      setError(messageOf(reason));
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const status = verification?.status ?? 'NOT_CONNECTED';
  return (
    <Panel
      title="STRAVA ACCOUNT"
      icon="run.png"
      className="ora-pixel-frame you-card you-strava-card"
    >
      {error && <Status kind="error">{error}</Status>}
      {message && <Status kind="empty">{message}</Status>}
      <div className="strava-account-status" role="status" aria-live="polite">
        <span className={`admin-status ${status.toLowerCase()}`}>{status.replace('_', ' ')}</span>
        {status === 'VERIFIED' ? (
          <div className="strava-account-identity">
            <strong>{verification?.athlete_name || 'Verified Strava athlete'}</strong>
            <span>ATHLETE ID: {verification?.athlete_id || '—'}</span>
          </div>
        ) : status === 'PENDING' ? (
          <p className="form-hint">Menunggu persetujuan penyelenggara.</p>
        ) : (
          <p className="form-hint">
            Gunakan satu link aktivitas Strava terbaru. Tidak ada aktivitas atau XP yang dibuat saat verifikasi.
          </p>
        )}
      </div>
      {status !== 'VERIFIED' && status !== 'PENDING' && (
        <form className="strava-account-form" onSubmit={(event) => void submit(event)}>
          <label htmlFor="strava-verification-link">STRAVA ACTIVITY LINK</label>
          <input
            id="strava-verification-link"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://strava.app.link/..."
            inputMode="url"
            autoComplete="off"
            required
          />
          <button className="pixel-button" type="submit" disabled={busy}>
            {busy ? 'CHECKING...' : 'SUBMIT FOR VERIFICATION'}
          </button>
        </form>
      )}
      {status === 'REJECTED' && verification?.rejection_reason && (
        <p className="activity-import-user-message">Reason: {verification.rejection_reason}</p>
      )}
    </Panel>
  );
}

function GuildPage({ session }: { session: Session }) {
  const [guild, setGuild] = useState<GuildData | null>(null);
  const [board, setBoard] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState('');
  const [rankingMode, setRankingMode] = useState<'SEASON' | 'LIFETIME'>('SEASON');
  const [view, setView] = useState<'MY_GUILD' | 'GLOBAL' | 'GUILDS'>(
    'MY_GUILD',
  );
  useEffect(() => {
    setError('');
    void Promise.all([api.guild(rankingMode), api.leaderboard('GLOBAL', 'TOTAL_XP', rankingMode)])
      .then(([guildResult, boardResult]) => {
        setGuild(guildResult.data);
        setBoard(boardResult.data);
      })
      .catch((reason) => setError(messageOf(reason)));
  }, [rankingMode]);
  return (
    <div className="guild-page">
      <header className="guild-page-header">
        <h1>GUILD HALL</h1>
        <p>YOUR ADVENTURE COMMUNITY</p>
      </header>
      {error && <Status kind="error">{error}</Status>}
      <div
        className="tab-row guild-ranking-mode-tabs"
        role="tablist"
        aria-label="Ranking period"
      >
        {(['SEASON', 'LIFETIME'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            className={rankingMode === mode ? 'active' : ''}
            role="tab"
            aria-selected={rankingMode === mode}
            onClick={() => setRankingMode(mode)}
          >
            {mode}
          </button>
        ))}
      </div>
      <div
        className="tab-row guild-view-tabs"
        role="tablist"
        aria-label="Guild views"
      >
        {(
          [
            ['MY_GUILD', 'MY GUILD'],
            ['GLOBAL', 'GLOBAL RANKING'],
            ['GUILDS', 'GUILD RANKING'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={view === value ? 'active' : ''}
            role="tab"
            aria-selected={view === value}
            onClick={() => setView(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {view === 'MY_GUILD' && guild?.guild && (
        <Panel
          title={guild.guild.name}
          icon="guild.png"
          className="guild-panel guild-hero-panel ora-pixel-frame"
          frameContent
          frameArtworkClassName="guild-hero-artwork"
        >
          <Asset name="guild.png" alt="Original guild emblem" size={56} />
          <div className="stat-grid">
            <Stat label="MEMBERS" value={String(guild.guild.member_count)} />
            <Stat label="GUILD XP" value={String(guild.guild.total_xp)} />
            <Stat
              label="DISTANCE"
              value={`${guild.guild.total_distance_km.toFixed(1)} KM`}
            />
          </div>
        </Panel>
      )}
      {view === 'GLOBAL' && (
        <Panel
          title={`GLOBAL RANKING · ${rankingMode}`}
          icon="trophy.png"
          className="guild-panel guild-ranking-panel ora-pixel-frame"
          frameContent
        >
          <div
            className="ranking-table"
            role="table"
            aria-label="Global ranking"
          >
            <div
              className="ranking-row ranking-row--global ranking-heading"
              role="row"
            >
              <span role="columnheader">RANK</span>
              <span role="columnheader">RUNNER</span>
              <span className="ranking-cell--numeric" role="columnheader">
                KM
              </span>
              <span className="ranking-cell--numeric" role="columnheader">
                XP
              </span>
              <span className="ranking-cell--level" role="columnheader">
                LV
              </span>
            </div>
            {board?.entries.map((entry) => {
              const current = entry.nik === session.participant.nik;
              return (
                <div
                  className={`ranking-row ranking-row--global${current ? ' ranking-row--current' : ''}`}
                  key={`${entry.rank}-${entry.nickname}`}
                  role="row"
                  aria-current={current ? 'true' : undefined}
                >
                  <div className="ranking-row-primary" role="presentation">
                    <span className="ranking-cell--rank" role="cell">
                      #{entry.rank}
                    </span>
                    <span className="ranking-name" role="cell">
                      <strong>{entry.nickname}</strong>
                      <small>{entry.guild || 'NO GUILD'}</small>
                    </span>
                  </div>
                  <div className="ranking-row-secondary" role="presentation">
                    <span
                      className="ranking-cell--numeric"
                      role="cell"
                      aria-label={`Distance ${entry.total_distance_km.toFixed(1)} KM`}
                    >
                      <small
                        className="ranking-mobile-label"
                        aria-hidden="true"
                      >
                        KM
                      </small>
                      {entry.total_distance_km.toFixed(1)}
                    </span>
                    <span
                      className="ranking-cell--numeric"
                      role="cell"
                      aria-label={`XP ${entry.total_xp}`}
                    >
                      <small
                        className="ranking-mobile-label"
                        aria-hidden="true"
                      >
                        XP
                      </small>
                      {entry.total_xp}
                    </span>
                    <span
                      className="ranking-cell--level"
                      role="cell"
                      aria-label={`Level ${entry.current_level}`}
                    >
                      <small
                        className="ranking-mobile-label"
                        aria-hidden="true"
                      >
                        LV
                      </small>
                      {entry.current_level}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {board && <p>Your rank: {board.current_user_rank ?? '—'}</p>}
        </Panel>
      )}
      {view === 'MY_GUILD' && guild?.members.length ? (
        <Panel
          title="GUILD MEMBERS"
          icon="guild.png"
          className="guild-panel guild-members-panel ora-pixel-frame"
          frameContent
        >
          <div
            className="ranking-table"
            role="table"
            aria-label="My guild members"
          >
            <div
              className="ranking-row ranking-row--members ranking-heading"
              role="row"
            >
              <span role="columnheader">MEMBER</span>
              <span className="ranking-cell--numeric" role="columnheader">
                KM
              </span>
              <span className="ranking-cell--numeric" role="columnheader">
                XP
              </span>
              <span className="ranking-cell--level" role="columnheader">
                LV
              </span>
            </div>
            {guild.members.map((member) => (
              <div
                className="ranking-row ranking-row--members"
                key={`${member.nickname}-${member.current_level}`}
                role="row"
              >
                <div className="ranking-row-primary" role="presentation">
                  <span className="ranking-name" role="cell">
                    {member.nickname}
                  </span>
                </div>
                <div className="ranking-row-secondary" role="presentation">
                  <span
                    className="ranking-cell--numeric"
                    role="cell"
                    aria-label={`Distance ${member.total_distance_km.toFixed(1)} KM`}
                  >
                    <small className="ranking-mobile-label" aria-hidden="true">
                      KM
                    </small>
                    {member.total_distance_km.toFixed(1)}
                  </span>
                  <span
                    className="ranking-cell--numeric"
                    role="cell"
                    aria-label={`XP ${member.total_xp}`}
                  >
                    <small className="ranking-mobile-label" aria-hidden="true">
                      XP
                    </small>
                    {member.total_xp}
                  </span>
                  <span
                    className="ranking-cell--level"
                    role="cell"
                    aria-label={`Level ${member.current_level}`}
                  >
                    <small className="ranking-mobile-label" aria-hidden="true">
                      LV
                    </small>
                    {member.current_level}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
      {view === 'GUILDS' && (
        <Panel
          title={`GUILD RANKING · ${rankingMode}`}
          icon="guild.png"
          className="guild-panel guild-ranking-panel ora-pixel-frame"
          frameContent
        >
          <div
            className="ranking-table"
            role="table"
            aria-label="Guild ranking"
          >
            <div
              className="ranking-row ranking-row--guilds ranking-heading"
              role="row"
            >
              <span className="ranking-cell--rank" role="columnheader">
                RANK
              </span>
              <span role="columnheader">GUILD</span>
              <span className="ranking-cell--numeric" role="columnheader">
                MEMBERS
              </span>
              <span className="ranking-cell--numeric" role="columnheader">
                KM
              </span>
              <span className="ranking-cell--numeric" role="columnheader">
                XP
              </span>
            </div>
            {(guild?.guild_rankings || []).map((entry) => (
              <div
                className="ranking-row ranking-row--guilds"
                key={entry.id}
                role="row"
              >
                <div className="ranking-row-primary" role="presentation">
                  <span className="ranking-cell--rank" role="cell">
                    #{entry.rank}
                  </span>
                  <span className="ranking-name ranking-guild-name" role="cell">
                    <Asset name="guild.png" alt="" size={28} />
                    <strong>{entry.name}</strong>
                  </span>
                </div>
                <div className="ranking-row-secondary" role="presentation">
                  <span
                    className="ranking-cell--numeric"
                    role="cell"
                    aria-label={`Members ${entry.member_count}`}
                  >
                    <small className="ranking-mobile-label" aria-hidden="true">
                      MEMBERS
                    </small>
                    {entry.member_count}
                  </span>
                  <span
                    className="ranking-cell--numeric"
                    role="cell"
                    aria-label={`Distance ${entry.total_distance_km.toFixed(1)} KM`}
                  >
                    <small className="ranking-mobile-label" aria-hidden="true">
                      KM
                    </small>
                    {entry.total_distance_km.toFixed(1)}
                  </span>
                  <span
                    className="ranking-cell--numeric"
                    role="cell"
                    aria-label={`XP ${entry.total_xp}`}
                  >
                    <small className="ranking-mobile-label" aria-hidden="true">
                      XP
                    </small>
                    {entry.total_xp}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}

function ProfilePage({
  session,
  onSession,
  onLogout,
}: {
  session: Session;
  onSession: (session: Session) => void;
  onLogout: () => void;
}) {
  const [nickname, setNickname] = useState(session.participant.nickname || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [activities, setActivities] = useState<ActivityData[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState('');
  useEffect(() => {
    void api
      .activities(100)
      .then((result) => setActivities(result.data.activities))
      .catch(() => setActivityError('Unable to load adventure history.'))
      .finally(() => setActivityLoading(false));
    if (window.location.hash === '#adventure-log') {
      window.requestAnimationFrame(() =>
        document.getElementById('adventure-log')?.scrollIntoView(),
      );
    }
  }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api.updateProfile(nickname);
      onSession({ ...session, participant: result.data.participant });
      setMessage('Profile saved.');
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="you-page">
      <header className="you-page-header">
        <h1>ADVENTURER PROFILE</h1>
        <p>PARTICIPANT SETTINGS</p>
      </header>
      <Panel
        title="IDENTITY"
        icon="you.png"
        className="ora-pixel-frame you-card you-identity-card"
      >
        {error && <Status kind="error">{error}</Status>}
        {message && <Status kind="empty">{message}</Status>}
        <PlayerIdentityHUD
          participant={session.participant}
          stats={session.stats}
          title={session.title}
          evolutionId={session.character?.current.id}
          showNik
        />
        <p className="you-profile-guild">GUILD: {session.participant.guild || '—'}</p>
        <div className="you-profile-stage">
          <CharacterRenderer
            className="you-profile-character you-profile-runner"
            character={session.character?.current}
            label="Current ORA character"
            animation="IDLE"
            aura={session.character?.primary_aura ?? session.character?.equipped_aura}
            secondaryAura={session.character?.secondary_aura}
            headEffect={session.character?.head_accessory ?? session.character?.equipped_head_effect}
            wings={session.character?.wings ?? session.character?.equipped_wings}
          />
        </div>
        <form onSubmit={(event) => void save(event)}>
          <label htmlFor="nickname">NICKNAME</label>
          <input
            id="nickname"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            minLength={session.nickname_rules.min_length}
            maxLength={session.nickname_rules.max_length}
            pattern={session.nickname_rules.allow_spaces
              ? session.nickname_rules.allow_numbers
                ? '[A-Za-z0-9 ]+'
                : '[A-Za-z ]+'
              : session.nickname_rules.allow_numbers
                ? '[A-Za-z0-9]+'
                : '[A-Za-z]+'}
            aria-describedby="nickname-hint"
            required
          />
          <small id="nickname-hint" className="form-hint">
            {session.nickname_rules.min_length}-{session.nickname_rules.max_length} karakter; spasi awal dan berulang akan dirapikan.
          </small>
          <button className="pixel-button" type="submit" disabled={busy}>
            {busy ? 'SAVING...' : 'SAVE PROFILE'}
          </button>
        </form>
        <PixelButton secondary onClick={onLogout}>
          LOG OUT
        </PixelButton>
        <Link className="pixel-button secondary you-customize-button" to="/wardrobe">
          CUSTOMIZE CHARACTER
        </Link>
      </Panel>
      <StravaAccountCard />
      <Panel
        title="RPG STATS"
        icon="trophy.png"
        className="ora-pixel-frame you-card you-stats-card"
      >
        <div className="stat-grid you-stats-grid">
          <Stat label="LEVEL" value={`${session.stats.current_level}`} />
          <Stat label="TOTAL XP" value={`${session.stats.total_xp} XP`} />
          <Stat
            label="DISTANCE"
            value={`${session.stats.total_distance_km.toFixed(1)} KM`}
          />
          <Stat
            label="ADVENTURES"
            value={`${session.stats.total_activities}`}
          />
        </div>
      </Panel>
      <div id="adventure-log">
        <UnifiedActivityHistory
          activities={activities}
          loading={activityLoading}
          error={activityError}
          className="ora-pixel-frame you-card you-history-card"
        />
      </div>
    </div>
  );
}

function Screen({ slug, children }: { slug: string; children: ReactNode }) {
  return (
    <AppShell slug={slug} prefix="">
      <div className="screen-stack">{children}</div>
    </AppShell>
  );
}

export default function Application() {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    api
      .me()
      .then((result) => setSession(result.data))
      .catch(() => setSession(null));
  }, []);
  const runFeatures = useRunFeatures(
    Boolean(session),
    location.pathname === '/run',
  );
  const updateCharacter = useCallback((character: CharacterState) => {
    setSession((current) => (current ? { ...current, character } : current));
  }, []);
  const updateTitle = useCallback((title: TitleState) => {
    setSession((current) => (current ? { ...current, title } : current));
  }, []);
  function logout() {
    void api.logout().finally(() => {
      setSession(null);
      navigate('/login');
    });
  }
  if (session === undefined)
    return (
      <div className="prototype">
        <main className="login-page">
          <Status kind="loading">Loading ORA session...</Status>
        </main>
      </div>
    );
  return (
    <>
      <Routes>
        <Route
          path="/login"
          element={
            session ? (
              <Navigate to="/home" replace />
            ) : (
              <Login onLogin={setSession} />
            )
          }
        />
        <Route
          path="/home"
          element={
            session ? (
              <Screen slug="home">
                <Home session={session} featureState={runFeatures} />
              </Screen>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/quest"
          element={
            session ? (
              <Screen slug="quest">
                <QuestPage onSession={setSession} />
              </Screen>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/run"
          element={
            session ? (
              <Screen slug="run">
                <RunPage featureState={runFeatures} />
              </Screen>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/guild"
          element={
            session ? (
              <Screen slug="guild">
                <GuildPage session={session} />
              </Screen>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/profile"
          element={
            session ? (
              <Screen slug="profile">
                <ProfilePage
                  session={session}
                  onSession={setSession}
                  onLogout={logout}
                />
              </Screen>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/wardrobe"
          element={
            session ? (
              <Screen slug="profile">
                <WardrobePage
                  initialCharacter={session.character}
                  onCharacterChange={updateCharacter}
                  initialTitle={session.title}
                  onTitleChange={updateTitle}
                />
              </Screen>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/"
          element={<Navigate to={session ? '/home' : '/login'} replace />}
        />
        <Route
          path="*"
          element={<Navigate to={session ? '/home' : '/login'} replace />}
        />
      </Routes>
    </>
  );
}
