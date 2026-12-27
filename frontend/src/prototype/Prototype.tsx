import { useState, type ReactNode } from 'react';
import {
  AppShell,
  Asset,
  Logo,
  Panel,
  Stat,
  Progress,
  LevelBadge,
  QuestCard,
  ActivityCard,
  GuildCard,
  PixelDialog,
  ConfirmControls,
} from '../ui/Pixel';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuraValidation } from './AuraValidation';
import './prototype.css';

function Login() {
  const navigate = useNavigate();
  return (
    <main className="login-page">
      <div className="login-box">
        <Logo />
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
        <LevelBadge>LEVEL 4</LevelBadge>
        <p>TOTAL XP - 1,240 (sample)</p>
        <Progress value={62} />
        <div className="stat-grid">
          <Stat label="ADVENTURES" value="12" />
          <Stat label="DISTANCE" value="48.2 km" />
        </div>
      </Panel>
      <ActivityCard title="LAST ADVENTURE">
        <div className="stat-grid">
          <Stat label="DISTANCE" value="5.0 km" />
          <Stat label="DURATION" value="32:18" />
          <Stat label="PACE" value="6:28" />
        </div>
      </ActivityCard>
      <QuestCard title="QUEST BOARD">
        <p>Sample daily and weekly quest states. No progress is calculated.</p>
        <Link className="pixel-button" to="/prototype/quest">
          VIEW QUESTS
        </Link>
      </QuestCard>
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
      <QuestCard title={`${tab} QUEST`}>
        <p>
          Quest preview using synthetic values. Target and reward are
          illustrative UI content, not gameplay rules.
        </p>
        <Progress value={40} />
        <span className="badge">IN PROGRESS</span>
      </QuestCard>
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
        <PixelDialog
          title="FINISH ADVENTURE?"
          onClose={() => setConfirm(false)}
        >
          <p>This is a visual preview. No activity will be saved.</p>
          <ConfirmControls>
            <button className="pixel-button" onClick={() => setConfirm(false)}>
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
          </ConfirmControls>
        </PixelDialog>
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
      <GuildCard title={view}>
        <p>Sample guild - synthetic roster</p>
        <div className="stat-grid">
          <Stat label="LEVEL" value="3" />
          <Stat label="TOTAL XP" value="4,200" />
          <Stat label="MEMBERS" value="8" />
        </div>
        <p className="demo-note">
          Guild emblem awaiting local ownership verification.
        </p>
      </GuildCard>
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
        <LevelBadge>LEVEL 4</LevelBadge>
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
  if (slug === 'aura-v2') {
    return (
      <div className="prototype aura-validation-shell">
        <AuraValidation />
      </div>
    );
  }
  const screens: Record<string, ReactNode> = {
    home: <Home />,
    quest: <Quest />,
    run: <Run />,
    guild: <Guild />,
    profile: <Profile />,
  };
  return (
    <AppShell
      slug={slug}
      prefix="/prototype"
      banner="ORA DESIGN PROTOTYPE - SYNTHETIC DATA"
    >
      {screens[slug] || <Home />}
    </AppShell>
  );
}
