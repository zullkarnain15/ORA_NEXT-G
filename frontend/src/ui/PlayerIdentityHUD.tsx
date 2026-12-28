import type { ParticipantData, ParticipantStats, TitleState } from '../types';
import { AvatarPortrait } from './AvatarPortrait';
import { TitleRenderer } from './TitleRenderer';

export function PlayerIdentityHUD({
  participant,
  stats,
  title,
  evolutionId,
  showNik = false,
  className = '',
}: {
  participant: ParticipantData;
  stats: ParticipantStats;
  title?: TitleState | null;
  evolutionId?: string | null;
  showNik?: boolean;
  className?: string;
}) {
  const currentXp = Math.max(stats.current_level_xp ?? 0, 0);
  const nextXp = stats.next_level_xp;
  const progress = nextXp
    ? Math.min(100, Math.max(0, ((stats.total_xp - currentXp) / Math.max(1, nextXp - currentXp)) * 100))
    : 100;
  return (
    <section className={`ora-player-identity ${className}`.trim()} aria-label="Player identity">
      <AvatarPortrait evolutionId={evolutionId} label={`${participant.nickname || participant.nik} avatar`} />
      <div className="ora-player-identity__body">
        {title?.active_title && <TitleRenderer title={title.active_title} mode="hud" />}
        <strong className="ora-player-identity__nickname">{participant.nickname || participant.nik}</strong>
        <span className="ora-player-identity__division">{participant.division || 'DIVISION PENDING'}</span>
        {showNik && <span className="ora-player-identity__nik">NIK {participant.nik}</span>}
        <div className="ora-player-identity__level-row">
          <span>LV {stats.current_level} · {stats.current_level_name}</span>
          <span>{stats.total_xp} XP</span>
        </div>
        <div className="ora-player-identity__xp-track" role="progressbar" aria-label="XP progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${progress}%` }} />
        </div>
        <small>{nextXp ? `${Math.max(0, nextXp - stats.total_xp)} XP TO NEXT LEVEL` : 'MAX LEVEL'}</small>
      </div>
    </section>
  );
}
