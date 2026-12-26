import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  Activity,
  CheckCircle2,
  CircleAlert,
  RefreshCw,
  Server,
} from 'lucide-react';

import { api } from './api';
import { applyUpdate } from './pwa';
import type { HealthData, ReadinessData, VersionData } from './types';
import { PixelButton } from './ui/Pixel';

const Prototype = import.meta.env.DEV
  ? lazy(() => import('./prototype/Prototype'))
  : null;
const ParticipantApplication = lazy(() => import('./Application'));
const AdminApplication = lazy(() => import('./AdminApplication'));

type ConnectionState = 'loading' | 'connected' | 'degraded' | 'unavailable';

interface FoundationState {
  health?: HealthData;
  readiness?: ReadinessData;
  version?: VersionData;
  error?: string;
}

function App() {
  const [update, setUpdate] = useState(false);
  useEffect(() => {
    const notify = () => setUpdate(true);
    window.addEventListener('ora-update-available', notify);
    return () => window.removeEventListener('ora-update-available', notify);
  }, []);
  const pathname = window.location.pathname;
  let content: ReactNode;
  if (Prototype && pathname.startsWith('/prototype'))
    content = (
      <Suspense fallback={<main>Loading design preview...</main>}>
        <Prototype />
      </Suspense>
    );
  else if (import.meta.env.DEV && pathname === '/dev/status')
    content = <FoundationApp />;
  else if (pathname.startsWith('/admin'))
    content = (
      <Suspense fallback={<main>Loading Admin Center...</main>}>
        <AdminApplication />
      </Suspense>
    );
  else
    content = (
      <Suspense fallback={<main>Loading ORA...</main>}>
        <ParticipantApplication />
      </Suspense>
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
      {content}
    </>
  );
}

function FoundationApp() {
  const [state, setState] = useState<ConnectionState>('loading');
  const [details, setDetails] = useState<FoundationState>({});

  const checkConnection = useCallback(async () => {
    setState('loading');
    setDetails({});
    try {
      const [health, readiness, version] = await Promise.all([
        api.health(),
        api.readiness(),
        api.version(),
      ]);
      setDetails({
        health: health.data,
        readiness: readiness.data,
        version: version.data,
      });
      setState(readiness.data.ready ? 'connected' : 'degraded');
    } catch (error) {
      setState('unavailable');
      setDetails({
        error:
          error instanceof Error
            ? error.message
            : 'The backend could not be reached.',
      });
    }
  }, []);

  useEffect(() => {
    void checkConnection();
  }, [checkConnection]);

  const status = {
    loading: {
      label: 'Checking backend',
      tone: 'text-slate-300',
      Icon: RefreshCw,
    },
    connected: {
      label: 'Connected',
      tone: 'text-green-300',
      Icon: CheckCircle2,
    },
    degraded: {
      label:
        details.readiness?.checks.database === 'unavailable'
          ? 'Database unavailable'
          : 'Database schema pending',
      tone: 'text-orange-200',
      Icon: CircleAlert,
    },
    unavailable: {
      label: 'Backend unavailable',
      tone: 'text-red-200',
      Icon: CircleAlert,
    },
  }[state];
  const StatusIcon = status.Icon;

  return (
    <main className="min-h-screen bg-[#1f2937] px-4 py-8 text-[#f8fafc] sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl items-center justify-center">
        <section
          className="w-full rounded-3xl border border-slate-600 bg-[#313742] p-6 shadow-2xl shadow-slate-950/30 sm:p-10"
          aria-labelledby="page-title"
        >
          <div className="mb-10 flex items-start justify-between gap-4">
            <div>
              <p className="mb-2 font-['Barlow_Condensed'] text-sm font-semibold uppercase tracking-[0.2em] text-orange-300">
                Application foundation
              </p>
              <h1
                id="page-title"
                className="font-['Barlow_Condensed'] text-4xl font-bold tracking-tight sm:text-5xl"
              >
                ORA_NEXT-G
              </h1>
              <p className="mt-2 max-w-xl text-base leading-7 text-slate-300">
                A live connectivity check for the next-generation ORA platform.
              </p>
            </div>
            <div
              className="rounded-2xl bg-slate-800/70 p-3 text-orange-300"
              aria-hidden="true"
            >
              <Activity size={28} />
            </div>
          </div>

          <div
            className="mb-6 flex flex-col gap-4 rounded-2xl border border-slate-600 bg-slate-900/30 p-4 sm:flex-row sm:items-center sm:justify-between"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-3">
              <StatusIcon
                className={
                  state === 'loading'
                    ? `${status.tone} animate-spin`
                    : status.tone
                }
                size={22}
                aria-hidden="true"
              />
              <div>
                <p className="text-sm text-slate-400">Backend status</p>
                <p className={`font-semibold ${status.tone}`}>{status.label}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void checkConnection()}
              disabled={state === 'loading'}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 font-semibold text-slate-950 transition-colors duration-200 hover:bg-orange-400 disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw size={17} aria-hidden="true" /> Retry connection
            </button>
          </div>

          {state === 'unavailable' ? (
            <div
              className="rounded-2xl border border-red-400/50 bg-red-950/30 p-4 text-red-100"
              role="alert"
            >
              <p className="font-semibold">Connection failed</p>
              <p className="mt-1 text-sm leading-6 text-red-200">
                {details.error}
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              <InfoCard label="Frontend" value="v0.1.0" />
              <InfoCard
                label="Backend"
                value={details.version?.version ?? 'Loading…'}
              />
              <InfoCard
                label="API health"
                value={details.health?.status ?? 'Loading…'}
                icon={<Server size={16} aria-hidden="true" />}
              />
            </div>
          )}

          {details.readiness && (
            <p className="mt-6 text-sm leading-6 text-slate-400">
              Readiness scope: {details.readiness.scope}
            </p>
          )}
          <p className="mt-8 border-t border-slate-600 pt-5 text-xs leading-5 text-slate-500">
            Temporary developer screen · no participant features are implemented
            in Sprint 1.
          </p>
        </section>
      </div>
    </main>
  );
}

function InfoCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-600 bg-slate-800/45 p-4">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 flex items-center gap-2 text-lg font-semibold text-slate-100">
        {icon}
        {value}
      </p>
    </div>
  );
}

export default App;
