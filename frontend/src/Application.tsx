import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api';
import { applyUpdate } from './pwa';
import { AppShell, Asset, Logo, Panel, PixelButton, Status } from './ui/Pixel';
import './prototype/prototype.css';

const screen: Record<
  string,
  { title: string; subtitle: string; panels: [string, string][] }
> = {
  home: {
    title: 'ADVENTURER CARD',
    subtitle: 'PARTICIPANT SESSION PENDING',
    panels: [
      ['ADVENTURER CARD', 'you.png'],
      ['LAST ADVENTURE', 'adventure.png'],
      ['QUEST BOARD', 'quest.png'],
    ],
  },
  quest: {
    title: 'QUEST BOARD',
    subtitle: 'MISSIONS UNAVAILABLE',
    panels: [
      ['DAILY QUEST', 'quest.png'],
      ['CLAIM STATE', 'trophy.png'],
    ],
  },
  run: {
    title: 'RUN ADVENTURE',
    subtitle: 'GPS TRACKING UNAVAILABLE',
    panels: [
      ['GPS STATUS', 'location.png'],
      ['ADVENTURE METRICS', 'run.png'],
    ],
  },
  guild: {
    title: 'GUILD HALL',
    subtitle: 'GUILD DIRECTORY UNAVAILABLE',
    panels: [['MEMBERS', 'guild.png']],
  },
  profile: {
    title: 'ADVENTURER PROFILE',
    subtitle: 'PARTICIPANT SESSION PENDING',
    panels: [
      ['STATUS', 'level.png'],
      ['RPG STATS', 'trophy.png'],
      ['ADVENTURE LOG', 'adventure.png'],
    ],
  },
};

function Login() {
  return (
    <div className="prototype">
      <main className="login-page">
        <div className="login-box">
          <Logo />
          <p className="login-brand-name">OTO RUNNERS ADVENTURE</p>
          <span className="badge">RPG - RUN PLAYING GAME</span>
          <Panel title="ENTER ORA" icon="lock.png">
            <Status kind="empty">
              Participant sign-in is not available yet.
            </Status>
            <form onSubmit={(event) => event.preventDefault()}>
              <label>
                NIK
                <input
                  name="nik"
                  inputMode="numeric"
                  autoComplete="off"
                  disabled
                  placeholder="NIK"
                />
              </label>
              <label>
                PIN
                <input
                  name="pin"
                  type="password"
                  autoComplete="off"
                  disabled
                  placeholder="PIN"
                />
              </label>
              <button className="pixel-button" disabled>
                ENTER ORA
              </button>
            </form>
          </Panel>
        </div>
      </main>
    </div>
  );
}

function Connectivity() {
  const [state, setState] = useState<'idle' | 'loading' | 'online' | 'error'>(
    'idle',
  );
  const [message, setMessage] = useState('');
  const check = async () => {
    setState('loading');
    try {
      const health = await api.health();
      setMessage(
        health.data.status === 'ok'
          ? 'API available; participant services pending.'
          : 'API response requires review.',
      );
      setState('online');
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Connection unavailable.',
      );
      setState('error');
    }
  };
  useEffect(() => {
    if (!navigator.onLine)
      setMessage('You are offline. The application shell remains available.');
  }, []);
  return (
    <Panel title="CONNECTION" icon="location.png">
      <Status
        kind={
          state === 'error'
            ? 'error'
            : state === 'loading'
              ? 'loading'
              : 'empty'
        }
      >
        {state === 'idle'
          ? message || 'Connection has not been checked.'
          : state === 'loading'
            ? 'Checking connection…'
            : message}
      </Status>
      <PixelButton onClick={() => void check()} disabled={state === 'loading'}>
        RETRY CONNECTION
      </PixelButton>
    </Panel>
  );
}

function Page({ slug }: { slug: keyof typeof screen }) {
  const item = screen[slug];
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
  return (
    <AppShell slug={slug} prefix="">
      <header>
        <h1>{item.title}</h1>
        <p>{item.subtitle}</p>
      </header>
      {slug === 'home' && (
        <div className="greeting">
          <div>
            <p className="eyebrow">WELCOME BACK</p>
            <h1>ADVENTURER CARD</h1>
            <p>Participant data unavailable</p>
          </div>
          <Asset name="awan.png" alt="Original Awan mascot" size={82} />
        </div>
      )}
      {!online && (
        <Status kind="offline">
          Offline. Participant data is unavailable.
        </Status>
      )}
      {item.panels.map(([title, icon]) => (
        <Panel key={title} title={title} icon={icon}>
          <Status kind="empty">
            This feature is pending. No participant data is loaded.
          </Status>
        </Panel>
      ))}
      {slug === 'home' && <Connectivity />}
      {slug === 'run' && <PixelButton disabled>START ADVENTURE</PixelButton>}
    </AppShell>
  );
}

export default function Application() {
  const location = useLocation();
  const [update, setUpdate] = useState(false);
  useEffect(() => {
    const notify = () => setUpdate(true);
    window.addEventListener('ora-update-available', notify);
    return () => window.removeEventListener('ora-update-available', notify);
  }, []);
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
      <Routes location={location}>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        {Object.keys(screen).map((slug) => (
          <Route key={slug} path={`/${slug}`} element={<Page slug={slug} />} />
        ))}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </>
  );
}
