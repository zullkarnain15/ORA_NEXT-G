import type { CSSProperties } from 'react';
import type { QuestData } from '../types';
import questDistance from '../assets/orathia/quests/quest-distance.webp';
import questDuration from '../assets/orathia/quests/quest-duration.webp';
import questGuild from '../assets/orathia/quests/quest-guild.webp';
import questRunCount from '../assets/orathia/quests/quest-run-count.webp';
import questRunDays from '../assets/orathia/quests/quest-run-days.webp';
import questStreak from '../assets/orathia/quests/quest-streak.webp';
import questXp from '../assets/orathia/quests/quest-xp.webp';
import { PixelButton, Status } from './Pixel';

const questArtwork: Record<string, string> = {
  DISTANCE: questDistance,
  RUN_COUNT: questRunCount,
  DURATION: questDuration,
  RUN_DAYS: questRunDays,
  STREAK: questStreak,
  XP: questXp,
  GUILD_DISTANCE: questGuild,
};

function questArtFor(type: string) {
  return questArtwork[type.trim().toUpperCase()];
}

function questStatus(quest: QuestData) {
  if (quest.claimed) return 'Claimed for this period.';
  if (quest.claim_blocked_reason) return quest.claim_blocked_reason;
  if (quest.completed) return 'Completed.';
  return 'In progress.';
}

export function QuestMissionCard({
  quest,
  busy,
  onClaim,
}: {
  quest: QuestData;
  busy: boolean;
  onClaim: () => void;
}) {
  const progress = Number.isFinite(quest.progress_percent)
    ? Math.max(0, Math.min(100, quest.progress_percent))
    : 0;
  const art = questArtFor(quest.quest_type);
  const periodLabel = quest.period_type?.toUpperCase();
  const style = {
    '--quest-art': art ? `url(${art})` : 'none',
  } as CSSProperties;

  return (
    <article className="quest-mission-card ora-pixel-frame" style={style}>
      <div className="quest-mission-scenic" aria-hidden="true" />
      <div className="quest-mission-body">
        <div className="quest-mission-heading">
          {periodLabel && (
            <span className="quest-period-badge">{periodLabel}</span>
          )}
          <h2>{quest.name}</h2>
        </div>
        <div className="quest-progress-summary">
          <span>
            {quest.progress} / {quest.target_value} {quest.unit}
          </span>
          <strong>{Math.round(progress)}%</strong>
        </div>
        <div
          className="quest-progress-track"
          role="progressbar"
          aria-label={`${quest.name} progress`}
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className="quest-mission-footer">
          <Status kind="empty">
            <span className="quest-status-dot" aria-hidden="true" />
            {questStatus(quest)}
          </Status>
          <span className="quest-reward">
            <span aria-hidden="true">XP</span> {quest.reward_xp}
          </span>
        </div>
        {quest.claimable && !quest.claimed && (
          <PixelButton onClick={onClaim} disabled={busy}>
            {busy ? 'CLAIMING...' : 'CLAIM REWARD'}
          </PixelButton>
        )}
      </div>
    </article>
  );
}
