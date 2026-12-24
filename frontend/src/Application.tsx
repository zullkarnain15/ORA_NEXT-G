/* global HTMLVideoElement, MediaStream */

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
import { api } from './api';
import { applyUpdate } from './pwa';
import { syncQueued } from './offlineQueue';
import {
  AppShell,
  Asset,
  LevelBadge,
  Logo,
  Panel,
  PixelButton,
  Progress,
  Stat,
  Status,
} from './ui/Pixel';
import type {
  ActivityData,
  GuildData,
  LeaderboardData,
  ParticipantData,
  ParticipantStats,
  QuestData,
  RunFeatureFlags,
} from './types';
import './prototype/prototype.css';

type Session = { participant: ParticipantData; stats: ParticipantStats };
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

function Home({ session }: { session: Session }) {
  const { participant, stats } = session;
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
    <>
      <header>
        <h1>ADVENTURER CARD</h1>
        <p>YOUR ORA JOURNEY</p>
      </header>
      <div className="greeting">
        <div>
          <p className="eyebrow">WELCOME BACK</p>
          <h1>{participant.nickname || participant.nik}</h1>
          <p>{participant.guild || 'Guild pending'}</p>
        </div>
        <Asset name="awan.png" alt="Original Awan mascot" size={82} />
      </div>
      <Panel title="LEVEL PROGRESS" icon="level.png">
        <LevelBadge>
          LEVEL {stats.current_level} · {stats.current_level_name}
        </LevelBadge>
        <Progress value={progress} label="Progress to next level" />
        <p>
          {stats.total_xp} XP
          {stats.next_level_xp
            ? ` / ${stats.next_level_xp} XP`
            : ' · MAX LEVEL'}
        </p>
      </Panel>
      <div className="stat-grid">
        <Stat label="ACTIVITIES" value={String(stats.total_activities)} />
        <Stat
          label="DISTANCE"
          value={`${stats.total_distance_km.toFixed(1)} KM`}
        />
        <Stat
          label="TIME"
          value={`${Math.round(stats.total_duration_seconds / 60)} MIN`}
        />
      </div>
      <Panel
        title="ADVENTURE STAMP"
        icon="location.png"
        className="feature-card"
      >
        <p>SCAN EVENT QR · CLAIM YOUR XP</p>
        <Link className="pixel-button" to="/run">
          OPEN ATTENDANCE
        </Link>
      </Panel>
      <Panel title="LATEST ADVENTURE" icon="adventure.png">
        {latest ? (
          <div className="activity-row">
            <strong>{latest.distance_km.toFixed(2)} KM</strong>
            <span>{Math.round(latest.duration_seconds / 60)} MIN</span>
          </div>
        ) : (
          <Status kind="empty">NO ADVENTURE YET</Status>
        )}
      </Panel>
      <Panel title="QUEST BOARD" icon="quest.png">
        <p>
          {quests.length} active mission{quests.length === 1 ? '' : 's'}.
        </p>
        <Link className="pixel-button secondary" to="/quest">
          VIEW QUESTS
        </Link>
      </Panel>
      <OfflineNotice />
    </>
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
      setQuests((await api.quests()).data.quests);
    } catch (reason) {
      setError(messageOf(reason));
    }
  };
  useEffect(() => {
    void load();
  }, []);
  async function claim(id: string) {
    setBusy(id);
    setError('');
    setMessage('');
    try {
      const result = await api.claimQuest(id);
      setMessage(`${result.data.status}: ${result.data.xp_awarded} XP`);
      onSession((await api.me()).data);
      await load();
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <header>
        <h1>QUEST BOARD</h1>
        <p>LEGACY ORA MISSIONS</p>
      </header>
      {error && <Status kind="error">{error}</Status>}
      {message && <Status kind="empty">{message}</Status>}
      <div className="tab-row" role="tablist" aria-label="Quest periods">
        {['ALL', 'DAILY', 'WEEKLY', 'MONTHLY'].map((value) => (
          <button
            key={value}
            type="button"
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
      {quests
        .filter(
          (quest) =>
            period === 'ALL' || quest.period_type.toUpperCase() === period,
        )
        .map((quest) => (
          <Panel key={quest.id} title={quest.name} icon="quest.png">
            <p>
              {quest.progress} / {quest.target_value} {quest.unit} · reward{' '}
              {quest.reward_xp} XP
            </p>
            <Progress
              value={quest.progress_percent}
              label={`${quest.name} progress`}
            />
            {quest.claimed ? (
              <Status kind="empty">Claimed for this period.</Status>
            ) : quest.claimable ? (
              <PixelButton
                onClick={() => void claim(quest.id)}
                disabled={busy === quest.id}
              >
                CLAIM REWARD
              </PixelButton>
            ) : (
              <Status kind="empty">
                {quest.claim_blocked_reason ||
                  (quest.completed ? 'Completed.' : 'In progress.')}
              </Status>
            )}
          </Panel>
        ))}
    </>
  );
}

function QrScanner({ onDetected }: { onDetected: (value: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(
    () => () => streamRef.current?.getTracks().forEach((track) => track.stop()),
    [],
  );
  async function start() {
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
      setMessage('Camera QR tidak didukung browser ini. Gunakan token manual.');
      return;
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      if (!videoRef.current) return;
      videoRef.current.srcObject = streamRef.current;
      await videoRef.current.play();
      setScanning(true);
      const detector = new Detector();
      let active = true;
      const scan = async () => {
        if (!active || !videoRef.current) return;
        const results = await detector.detect(videoRef.current);
        if (results[0]?.rawValue) {
          active = false;
          onDetected(results[0].rawValue);
          setScanning(false);
          streamRef.current?.getTracks().forEach((track) => track.stop());
          return;
        }
        window.setTimeout(() => void scan(), 250);
      };
      void scan();
    } catch {
      setMessage(
        'Camera access ditolak atau tidak tersedia. Gunakan token manual.',
      );
    }
  }
  return (
    <div className="qr-scanner">
      <PixelButton onClick={() => void start()} disabled={scanning}>
        {scanning ? 'SCANNING...' : 'SCAN QR CAMERA'}
      </PixelButton>
      {message && <Status kind="empty">{message}</Status>}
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
  const [activities, setActivities] = useState<ActivityData[]>([]);
  const [qrToken, setQrToken] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(0);
  const [runState, setRunState] = useState<
    'idle' | 'running' | 'paused' | 'finished'
  >('idle');
  const [runSeconds, setRunSeconds] = useState(0);
  const [showActivityImport, setShowActivityImport] = useState(false);
  const [activityImportUrl, setActivityImportUrl] = useState('');
  const [activityImportMessage, setActivityImportMessage] = useState('');
  const [activityImportResult, setActivityImportResult] = useState<
    'SUCCESS' | 'FAILED' | null
  >(null);
  const [activityImportSubmitting, setActivityImportSubmitting] =
    useState(false);
  const [activityImportHistory, setActivityImportHistory] = useState<
    Awaited<ReturnType<typeof api.activityImportHistory>>['data']['items']
  >([]);
  const featureFlags = featureState.flags;
  useEffect(() => {
    if (!featureFlags) return;
    if (featureFlags.ACTIVITY_HISTORY_ENABLED) {
      void api
        .runActivityHistory()
        .then((result) => setActivities(result.data.activities))
        .catch((reason) => setError(messageOf(reason)));
    } else {
      setActivities([]);
    }
    if (featureFlags.ACTIVITY_IMPORT_ENABLED) {
      void api
        .activityImportHistory()
        .then((result) => setActivityImportHistory(result.data.items))
        .catch(() => undefined);
    } else {
      setActivityImportHistory([]);
    }
    void syncQueued()
      .then((result) => setQueued(result.remaining))
      .catch(() => undefined);
  }, [featureFlags]);
  useEffect(() => {
    if (!featureFlags?.ACTIVITY_IMPORT_ENABLED) return undefined;
    if (
      !activityImportHistory.some((item) =>
        ['QUEUED', 'PROCESSING', 'PENDING_REVIEW'].includes(item.status),
      )
    ) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      void Promise.all([
        api.activityImportHistory(),
        featureFlags.ACTIVITY_HISTORY_ENABLED
          ? api.runActivityHistory()
          : Promise.resolve(null),
      ])
        .then(([history, activityResult]) => {
          setActivityImportHistory(history.data.items);
          if (activityResult) setActivities(activityResult.data.activities);
        })
        .catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activityImportHistory, featureFlags]);
  useEffect(() => {
    if (runState !== 'running') return undefined;
    const timer = window.setInterval(
      () => setRunSeconds((value) => value + 1),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [runState]);
  async function checkIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!qrToken.trim()) {
      setError('QR event token wajib diisi.');
      return;
    }
    setBusy(true);
    try {
      const result = await api.attendance(qrToken.trim());
      setMessage(`${result.data.status}: ${result.data.xp_awarded ?? 0} XP`);
      setQrToken('');
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }
  async function submitActivityImport() {
    setShowActivityImport(true);
    setActivityImportSubmitting(true);
    setActivityImportMessage('');
    setActivityImportResult(null);
    try {
      if (!activityImportUrl.trim()) {
        setActivityImportMessage('Paste a Strava activity link first.');
        return;
      }
      const result = await api.activityImportSubmit(activityImportUrl.trim());
      setActivityImportResult(
        ['FAILED', 'REJECTED'].includes(result.data.status)
          ? 'FAILED'
          : 'SUCCESS',
      );
      setActivityImportUrl('');
      const history = await api.activityImportHistory();
      setActivityImportHistory(history.data.items);
    } catch {
      setActivityImportResult('FAILED');
      setActivityImportMessage('');
    } finally {
      setActivityImportSubmitting(false);
    }
  }
  const liveRunActive =
    featureFlags?.LIVE_RUN_ENABLED === true ||
    runState === 'running' ||
    runState === 'paused';
  const activeCardCount = featureFlags
    ? Number(liveRunActive) +
      Number(featureFlags.ACTIVITY_IMPORT_ENABLED) +
      Number(featureFlags.ATTENDANCE_ENABLED) +
      Number(featureFlags.ACTIVITY_HISTORY_ENABLED)
    : 0;
  return (
    <>
      <header>
        <h1>RUN ADVENTURE</h1>
        <p>LIVE RUN, EVENT CHECK-IN, AND ACTIVITY HISTORY</p>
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
          {error && <Status kind="error">{error}</Status>}
          {message && <Status kind="empty">{message}</Status>}
          {liveRunActive && (
            <Panel title="LIVE RUN" icon="run.png">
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
            <Panel title="STRAVA ACTIVITY IMPORT" icon="adventure.png">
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
                Paste the full Strava share text or just the link.
              </p>
              <PixelButton
                secondary
                onClick={() => void submitActivityImport()}
                disabled={activityImportSubmitting}
              >
                {activityImportSubmitting ? 'SUBMITTING...' : 'SUBMIT ACTIVITY'}
              </PixelButton>
              {activityImportResult && (
                <p
                  className={`activity-import-result ${activityImportResult.toLowerCase()}`}
                  role="status"
                >
                  {activityImportResult}
                </p>
              )}
              {showActivityImport && activityImportMessage && (
                <Status kind="empty">{activityImportMessage}</Status>
              )}
            </Panel>
          )}
          {featureFlags.ATTENDANCE_ENABLED && (
            <Panel title="EVENT CHECK-IN" icon="location.png">
              <QrScanner onDetected={setQrToken} />
              <form onSubmit={(event) => void checkIn(event)}>
                <label htmlFor="qr-token">EVENT QR TOKEN</label>
                <input
                  id="qr-token"
                  value={qrToken}
                  onChange={(event) => setQrToken(event.target.value)}
                  autoComplete="off"
                  required
                />
                <button className="pixel-button" type="submit" disabled={busy}>
                  {busy ? 'CHECKING...' : 'CHECK IN'}
                </button>
              </form>
            </Panel>
          )}
          {featureFlags.ACTIVITY_IMPORT_ENABLED && (
            <Panel title="STRAVA IMPORT HISTORY" icon="adventure.png">
              {activityImportHistory.length === 0 ? (
                <Status kind="empty">NO IMPORT SUBMISSIONS</Status>
              ) : (
                activityImportHistory.map((item) => (
                  <div className="activity-row" key={item.id}>
                    <strong>
                      {String(item.activity.activity_title || item.source_url)}
                    </strong>
                    <span
                      className={`activity-import-result ${
                        ['APPROVED', 'DELIVERED', 'ALREADY_SYNCED'].includes(
                          item.status,
                        )
                          ? 'success'
                          : ['FAILED', 'REJECTED'].includes(item.status)
                            ? 'failed'
                            : 'pending'
                      }`}
                    >
                      {['APPROVED', 'DELIVERED', 'ALREADY_SYNCED'].includes(
                        item.status,
                      )
                        ? 'SUCCESS'
                        : ['FAILED', 'REJECTED'].includes(item.status)
                          ? 'FAILED'
                          : 'PENDING'}
                    </span>
                  </div>
                ))
              )}
            </Panel>
          )}
          {featureFlags.ACTIVITY_HISTORY_ENABLED && (
            <Panel title="ACTIVITY HISTORY" icon="adventure.png">
              {activities.length === 0 ? (
                <Status kind="empty">No activities recorded yet.</Status>
              ) : (
                activities.map((activity) => (
                  <div className="activity-row" key={activity.id}>
                    <strong>{activity.distance_km.toFixed(2)} KM</strong>
                    <span>
                      {Math.round(activity.duration_seconds / 60)} MIN ·{' '}
                      {new Date(activity.started_at).toLocaleDateString()}
                    </span>
                  </div>
                ))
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
    </>
  );
}

function GuildPage({ session }: { session: Session }) {
  const [guild, setGuild] = useState<GuildData | null>(null);
  const [board, setBoard] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<'MY_GUILD' | 'GLOBAL' | 'GUILDS'>(
    'MY_GUILD',
  );
  useEffect(() => {
    void Promise.all([api.guild(), api.leaderboard('GLOBAL')])
      .then(([guildResult, boardResult]) => {
        setGuild(guildResult.data);
        setBoard(boardResult.data);
      })
      .catch((reason) => setError(messageOf(reason)));
  }, []);
  return (
    <>
      <header>
        <h1>GUILD HALL</h1>
        <p>YOUR ADVENTURE COMMUNITY</p>
      </header>
      {error && <Status kind="error">{error}</Status>}
      <div className="tab-row" role="tablist" aria-label="Guild views">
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
        <Panel title={guild.guild.name} icon="guild.png">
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
        <Panel title="GLOBAL RANKING" icon="trophy.png">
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
                  <span className="ranking-cell--rank" role="cell">
                    #{entry.rank}
                  </span>
                  <span className="ranking-name" role="cell">
                    <strong>{entry.nickname}</strong>
                    <small>{entry.guild || 'NO GUILD'}</small>
                  </span>
                  <span className="ranking-cell--numeric" role="cell">
                    {entry.total_distance_km.toFixed(1)}
                  </span>
                  <span className="ranking-cell--numeric" role="cell">
                    {entry.total_xp}
                  </span>
                  <span className="ranking-cell--level" role="cell">
                    {entry.current_level}
                  </span>
                </div>
              );
            })}
          </div>
          {board && <p>Your rank: {board.current_user_rank ?? '—'}</p>}
        </Panel>
      )}
      {view === 'MY_GUILD' && guild?.members.length ? (
        <Panel title="GUILD MEMBERS" icon="guild.png">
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
                <span className="ranking-name" role="cell">
                  {member.nickname}
                </span>
                <span className="ranking-cell--numeric" role="cell">
                  {member.total_distance_km.toFixed(1)}
                </span>
                <span className="ranking-cell--numeric" role="cell">
                  {member.total_xp}
                </span>
                <span className="ranking-cell--level" role="cell">
                  {member.current_level}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
      {view === 'GUILDS' && (
        <Panel title="GUILD RANKING" icon="guild.png">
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
                <span className="ranking-cell--rank" role="cell">
                  #{entry.rank}
                </span>
                <span className="ranking-name ranking-guild-name" role="cell">
                  <Asset name="guild.png" alt="" size={28} />
                  <strong>{entry.name}</strong>
                </span>
                <span className="ranking-cell--numeric" role="cell">
                  {entry.member_count}
                </span>
                <span className="ranking-cell--numeric" role="cell">
                  {entry.total_distance_km.toFixed(1)}
                </span>
                <span className="ranking-cell--numeric" role="cell">
                  {entry.total_xp}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </>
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
  useEffect(() => {
    void api
      .activities(20)
      .then((result) => setActivities(result.data.activities));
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
    <>
      <header>
        <h1>ADVENTURER PROFILE</h1>
        <p>PARTICIPANT SETTINGS</p>
      </header>
      <Panel title="IDENTITY" icon="you.png">
        {error && <Status kind="error">{error}</Status>}
        {message && <Status kind="empty">{message}</Status>}
        <p>NIK: {session.participant.nik}</p>
        <p>Division: {session.participant.division || '—'}</p>
        <p>Guild: {session.participant.guild || '—'}</p>
        <form onSubmit={(event) => void save(event)}>
          <label htmlFor="nickname">NICKNAME</label>
          <input
            id="nickname"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            maxLength={8}
            pattern="[A-Za-z0-9]+"
            required
          />
          <button className="pixel-button" type="submit" disabled={busy}>
            {busy ? 'SAVING...' : 'SAVE PROFILE'}
          </button>
        </form>
        <PixelButton secondary onClick={onLogout}>
          LOG OUT
        </PixelButton>
      </Panel>
      <Panel title="RPG STATS" icon="trophy.png">
        <div className="stat-grid">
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
      <Panel title="ADVENTURE LOG" icon="adventure.png">
        {activities.length === 0 ? (
          <Status kind="empty">NO ADVENTURE YET</Status>
        ) : (
          activities.slice(0, 5).map((activity) => (
            <div className="activity-row" key={activity.id}>
              <strong>{activity.distance_km.toFixed(2)} KM</strong>
              <span>{new Date(activity.started_at).toLocaleDateString()}</span>
            </div>
          ))
        )}
      </Panel>
    </>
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
  const [update, setUpdate] = useState(false);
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
  useEffect(() => {
    const notify = () => setUpdate(true);
    window.addEventListener('ora-update-available', notify);
    return () => window.removeEventListener('ora-update-available', notify);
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
      {update && (
        <div className="pwa-update" role="status">
          A new ORA version is ready.{' '}
          <PixelButton onClick={() => void applyUpdate()}>
            UPDATE NOW
          </PixelButton>
        </div>
      )}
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
                <Home session={session} />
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
