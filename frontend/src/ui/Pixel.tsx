import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export const pages = [
  ['home', 'HOME', '/local-ora-assets/home.png'],
  ['quest', 'QUEST', '/local-ora-assets/quest.png'],
  ['run', 'RUN', '/local-ora-assets/run.png'],
  ['guild', 'GUILD', '/local-ora-assets/guild.png'],
  ['profile', 'YOU', '/local-ora-assets/you.png'],
] as const;

export function Asset({
  name,
  src,
  alt,
  size = 32,
}: {
  name?: string;
  src?: string;
  alt: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = src || (name ? `/local-ora-assets/${name}` : undefined);
  return failed ? (
    <span
      className="asset-fallback"
      aria-label={alt || 'ORA asset unavailable'}
    >
      ORA
    </span>
  ) : (
    <img
      className="pixel-asset"
      src={resolvedSrc}
      alt={alt}
      width={size}
      height={size}
      onError={() => setFailed(true)}
    />
  );
}

export function Logo() {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span
      className="login-logo asset-fallback"
      role="img"
      aria-label="ORA logo unavailable"
    >
      ORA
    </span>
  ) : (
    <img
      className="login-logo"
      src="/local-ora-assets/app.png"
      alt="OTO Runners Adventure application logo"
      onError={() => setFailed(true)}
    />
  );
}

export function Panel({
  title,
  icon,
  className = '',
  frameContent = false,
  frameArtworkClassName = '',
  children,
}: {
  title: string;
  icon?: string;
  className?: string;
  frameContent?: boolean;
  frameArtworkClassName?: string;
  children: ReactNode;
}) {
  const content = (
    <>
      <h2>
        {icon && <Asset name={icon} alt="" size={26} />}
        {title}
      </h2>
      {children}
    </>
  );
  return (
    <section
      className={`pixel-panel${frameContent ? ' pixel-frame-panel' : ''} ${className}`.trim()}
    >
      {frameContent ? (
        <>
          <div
            className={`pixel-panel-frame-artwork ${frameArtworkClassName}`.trim()}
            aria-hidden="true"
          />
          <div className="pixel-panel-frame-content">{content}</div>
        </>
      ) : (
        content
      )}
    </section>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function LevelBadge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>;
}

export function QuestCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Panel title={title} icon="quest.png">
      {children}
    </Panel>
  );
}

export function ActivityCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Panel title={title} icon="adventure.png">
      {children}
    </Panel>
  );
}

export function GuildCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Panel title={title} icon="guild.png">
      {children}
    </Panel>
  );
}

export function ConfirmControls({ children }: { children: ReactNode }) {
  return <div className="action-row">{children}</div>;
}

export function Progress({
  value,
  label = 'XP progress',
}: {
  value: number;
  label?: string;
}) {
  return (
    <div
      className="xp-track"
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function PixelButton({
  children,
  onClick,
  disabled = false,
  secondary = false,
  className = '',
  ariaPressed,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  secondary?: boolean;
  className?: string;
  ariaPressed?: boolean;
}) {
  return (
    <button
      type="button"
      className={`pixel-button${secondary ? ' secondary' : ''}${className ? ` ${className}` : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={ariaPressed}
    >
      {children}
    </button>
  );
}

export function Status({
  kind,
  children,
}: {
  kind: 'loading' | 'empty' | 'error' | 'offline';
  children: ReactNode;
}) {
  return (
    <p
      className="status-message"
      role={kind === 'error' ? 'alert' : 'status'}
      data-kind={kind}
    >
      {children}
    </p>
  );
}

export function PixelDialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('button')?.focus();
  }, []);
  return (
    <div className="modal-backdrop">
      <div
        ref={panel}
        className="pixel-panel dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
      >
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function AppShell({
  slug,
  prefix,
  children,
  banner,
}: {
  slug: string;
  prefix: string;
  children: ReactNode;
  banner?: string;
}) {
  return (
    <div className="prototype">
      {banner && <div className="demo-banner">{banner}</div>}
      <div className="app-frame">
        <div className="topbar">
          <Asset name="app.png" alt="Original ORA app icon" size={40} />
          <strong>OTO RUNNER ADVENTURE</strong>
        </div>
        <main className="screen-content">{children}</main>
        <nav className="bottom-nav" aria-label="Main navigation">
          {pages.map(([path, label, icon]) => (
            <Link
              key={path}
              className={slug === path ? 'selected' : ''}
              to={`${prefix}/${path}`}
              aria-current={slug === path ? 'page' : undefined}
            >
              <Asset src={icon} alt="" size={24} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
