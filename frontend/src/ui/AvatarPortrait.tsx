import noviceAdventurer from '../assets/orathia/portraits/novice-adventurer.png';
import adventureRunner from '../assets/orathia/portraits/adventure-runner.png';
import crimsonGuardian from '../assets/orathia/portraits/crimson-guardian.png';
import orathianChampion from '../assets/orathia/portraits/orathian-champion.png';

const portraits: Record<string, string> = {
  'novice-adventurer': noviceAdventurer,
  'adventure-runner': adventureRunner,
  'crimson-guardian': crimsonGuardian,
  'orathian-champion': orathianChampion,
};

export function AvatarPortrait({
  evolutionId,
  label,
  className = '',
}: {
  evolutionId?: string | null;
  label: string;
  className?: string;
}) {
  const source = portraits[evolutionId ?? ''] ?? noviceAdventurer;
  return (
    <span className={`ora-avatar-portrait ${className}`.trim()}>
      <img src={source} alt={label} draggable={false} />
    </span>
  );
}
