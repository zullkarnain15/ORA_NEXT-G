import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import './prototype.css';

const pages = [
  ['home', 'HOME', 'home.png'],
  ['quest', 'QUEST', 'quest.png'],
  ['run', 'RUN', 'run.png'],
  ['guild', 'GUILD', 'guild.png'],
  ['profile', 'YOU', 'you.png'],
] as const;

function Asset({
  name,
  alt,
  size = 32,
}: {
  name: string;
  alt: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="asset-fallback" aria-label={alt}>
      ORA
    </span>
  ) : (
    <img
      className="pixel-asset"
      src={`/local-ora-assets/${name}`}
      alt={alt}
      width={size}
      height={size}
      onError={() => setFailed(true)}
    />
  );
}

function Panel({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: string;
  children: ReactNode;
}) {
  return (
    <section className="pixel-panel">
      <h2>
        {icon && <Asset name={icon} alt="" size={26} />}
        {title}
      </h2>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Progress({ value }: { value: number }) {
  return (
    <div
      className="xp-track"
      role="progressbar"
      aria-label="Simulated XP progress"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${value}%` }} />
    </div>
  );
}

function Login() {
  const navigate = useNavigate();
  return (
    <main className="login-page">
      <div className="login-box">
        <img
          className="login-logo"
          src="/local-ora-assets/app.png"
          alt="Original ORA adventure emblem"
        />
        <p className="login-brand-name">OTO RUNNERS ADVENTURE</p>
        <span className="badge">RPG - RUN PLAYING GAME</span>
        <Panel title="ENTER ORA" icon="lock.png">
          <p className="demo-note">
            Design prototype - simulated login - synthetic data only
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              navigate('/prototype/home');
            }}
          >
            <label>
              NIK
              <input
                name="nik"
                autoComplete="off"
                required
                placeholder="Synthetic NIK"
              />
            </label>
            <label>
              PIN
              <input
                name="pin"
                type="password"
                autoComplete="off"
                required
                placeholder="****"
              />
            </label>
            <button className="pixel-button" type="submit">
              ENTER ORA
            </button>
          </form>
        </Panel>
      </div>
    </main>
  );
}

function Home() {
  return (
    <>
      <div className="greeting">
        <div>
          <p className="eyebrow">WELCOME BACK</p>
          <h1>ADVENTURER CARD</h1>
          <p>Runner Demo - Synthetic participant</p>
        </div>
        <Asset name="awan.png" alt="Original Awan mascot" size={82} />
      </div>
      <Panel title="ADVENTURER CARD" icon="you.png">
        <span className="badge">LEVEL 4</span>
        <p>TOTAL XP - 1,240 (sample)</p>
        <Progress value={62} />
        <div className="stat-grid">
          <Stat label="ADVENTURES" value="12" />
          <Stat label="DISTANCE" value="48.2 km" />
        </div>
      </Panel>
      <Panel title="LAST ADVENTURE" icon="adventure.png">
        <div className="stat-grid">
          <Stat label="DISTANCE" value="5.0 km" />
          <Stat label="DURATION" value="32:18" />
          <Stat label="PACE" value="6:28" />
        </div>
      </Panel>
      <Panel title="QUEST BOARD" icon="quest.png">
        <p>Sample daily and weekly quest states. No progress is calculated.</p>
        <Link className="pixel-button" to="/prototype/quest">
          VIEW QUESTS
        </Link>
      </Panel>
    </>
  );
}

function Quest() {
  const [tab, setTab] = useState('DAILY');
  return (
    <>
      <header>
        <h1>QUEST BOARD</h1>
        <p>ACTIVE MISSIONS FROM ORA MASTER - demo states</p>
      </header>
      <div className="tab-row">
        {['DAILY', 'WEEKLY', 'MONTHLY'].map((value) => (
          <button
            key={value}
            className={tab === value ? 'active' : ''}
            onClick={() => setTab(value)}
          >
            {value}
          </button>
        ))}
      </div>
      <Panel title={`${tab} QUEST`} icon="quest.png">
        <p>
          Quest preview using synthetic values. Target and reward are
          illustrative UI content, not gameplay rules.
        </p>
        <Progress value={40} />
        <span className="badge">IN PROGRESS</span>
      </Panel>
      <Panel title="CLAIM STATE" icon="trophy.png">
        <p>Claim preview only. No reward transaction is created.</p>
        <button className="pixel-button" disabled>
          CLAIM UNAVAILABLE IN PROTOTYPE
        </button>
      </Panel>
    </>
  );
}

function Run() {
  const [state, setState] = useState<'ready' | 'running' | 'paused'>('ready');
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <header>
        <h1>RUN ADVENTURE</h1>
        <p>OFFLINE GPS TRACKING - visual simulation only</p>
      </header>
      <Panel title="GPS STATUS" icon="location.png">
        <p>
          GPS disabled in this prototype. No location permission is requested.
        </p>
        <span className="badge">SIMULATED - {state.toUpperCase()}</span>
      </Panel>
      <Panel title="ADVENTURE METRICS" icon="run.png">
        <div className="stat-grid">
          <Stat label="DISTANCE" value="0.00 km" />
          <Stat label="ACTIVE DURATION" value="00:00" />
          <Stat label="AVG PACE" value="--:--" />
        </div>
      </Panel>
      <div className="action-row">
        {state === 'ready' ? (
          <button className="pixel-button" onClick={() => setState('running')}>
            START ADVENTURE
          </button>
        ) : (
          <>
            <button
              className="pixel-button"
              onClick={() =>
                setState(state === 'running' ? 'paused' : 'running')
              }
            >
              {state === 'running' ? 'PAUSE' : 'RESUME'}
            </button>
            <button
              className="pixel-button secondary"
              onClick={() => setConfirm(true)}
            >
              FINISH
            </button>
          </>
        )}
      </div>
      {confirm && (
        <div className="modal-backdrop">
          <div
            className="pixel-panel dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-title"
          >
            <h2 id="finish-title">FINISH ADVENTURE?</h2>
            <p>This is a visual preview. No activity will be saved.</p>
            <div className="action-row">
              <button
                className="pixel-button"
                onClick={() => setConfirm(false)}
              >
                KEEP RUNNING
              </button>
              <button
                className="pixel-button secondary"
                onClick={() => {
                  setState('ready');
                  setConfirm(false);
                }}
              >
                FINISH PREVIEW
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Guild() {
  const [view, setView] = useState('MEMBERS');
  return (
    <>
      <header>
        <h1>GUILD HALL</h1>
        <p>RUNNERS, RANKS, AND GUILD DIRECTORY</p>
      </header>
      <div className="tab-row">
        {['MEMBERS', 'RANK', 'GUILDS'].map((value) => (
          <button
            key={value}
            className={view === value ? 'active' : ''}
            onClick={() => setView(value)}
          >
            {value}
          </button>
        ))}
      </div>
      <Panel title={view} icon="guild.png">
        <p>Sample guild - synthetic roster</p>
        <div className="stat-grid">
          <Stat label="LEVEL" value="3" />
          <Stat label="TOTAL XP" value="4,200" />
          <Stat label="MEMBERS" value="8" />
        </div>
        <p className="demo-note">
          Guild emblem awaiting local ownership verification.
        </p>
      </Panel>
    </>
  );
}

function Profile() {
  return (
    <>
      <header>
        <h1>ADVENTURER PROFILE</h1>
        <p>Runner Demo - Synthetic participant</p>
      </header>
      <Panel title="STATUS" icon="level.png">
        <span className="badge">LEVEL 4</span>
        <div className="stat-grid">
          <Stat label="GUILD" value="Sample Guild" />
          <Stat label="TOTAL XP" value="1,240" />
        </div>
        <Progress value={62} />
      </Panel>
      <Panel title="RPG STATS" icon="trophy.png">
        <div className="stat-grid">
          <Stat label="TOTAL DISTANCE" value="48.2 km" />
          <Stat label="ADVENTURES" value="12" />
          <Stat label="TOTAL TIME" value="5h 18m" />
        </div>
      </Panel>
      <Panel title="ADVENTURE LOG" icon="adventure.png">
        <p>
          Sample activity history preview. Sync is unavailable in design mode.
        </p>
      </Panel>
      <Link className="pixel-button secondary" to="/prototype/login">
        BACK TO LOGIN
      </Link>
    </>
  );
}

export default function Prototype() {
  const location = useLocation();
  const slug = location.pathname.split('/')[2] || 'login';
  if (slug === 'login')
    return (
      <div className="prototype">
        <Login />
      </div>
    );
  const screens: Record<string, ReactNode> = {
    home: <Home />,
    quest: <Quest />,
    run: <Run />,
    guild: <Guild />,
    profile: <Profile />,
  };
  return (
    <div className="prototype">
      <div className="demo-banner">ORA DESIGN PROTOTYPE - SYNTHETIC DATA</div>
      <div className="app-frame">
        <div className="topbar">
          <Asset name="app.png" alt="Original ORA app icon" size={40} />
          <strong>OTO RUNNER ADVENTURE</strong>
        </div>
        <main className="screen-content">{screens[slug] || <Home />}</main>
        <nav className="bottom-nav" aria-label="Main navigation">
          {pages.map(([path, label, icon]) => (
            <Link
              key={path}
              className={slug === path ? 'selected' : ''}
              to={`/prototype/${path}`}
              aria-current={slug === path ? 'page' : undefined}
            >
              <Asset name={icon} alt="" size={24} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
