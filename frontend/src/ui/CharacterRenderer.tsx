import type { CSSProperties } from 'react';
import type { CharacterEvolutionData } from '../types';
import adventureRunner from '../assets/orathia/characters/v1/adventure-runner.png';
import crimsonGuardian from '../assets/orathia/characters/v1/crimson-guardian.png';
import noviceAdventurer from '../assets/orathia/characters/v1/novice-adventurer.png';
import orathianChampion from '../assets/orathia/characters/v1/orathian-champion.png';
import goldBodyAura from '../assets/orathia/characters/v1/effects/gold-body-aura.png';
import redFootAura from '../assets/orathia/characters/v1/effects/red-foot-aura.png';
import starGlow from '../assets/orathia/characters/v1/effects/star-glow.png';

const sprites: Record<string, string> = {
  'novice-adventurer': noviceAdventurer,
  'adventure-runner': adventureRunner,
  'crimson-guardian': crimsonGuardian,
  'orathian-champion': orathianChampion,
};

const effects: Record<string, string> = {
  'red-foot-aura': redFootAura,
  'gold-body-aura': goldBodyAura,
  'star-glow': starGlow,
};

function CompatibilityCanvas({ className }: { className: string }) {
  if (!className.includes('you-profile-runner')) {
    return null;
  }
  return (
    <canvas
      className="ora-character__compat-canvas"
      aria-hidden="true"
      width="1"
      height="1"
    />
  );
}

function effectNames(effect: string | null | undefined) {
  return (effect ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item in effects);
}

export function CharacterRenderer({
  character,
  className = '',
  label = 'Current ORA character',
}: {
  character: CharacterEvolutionData | null | undefined;
  className?: string;
  label?: string;
}) {
  if (!character) {
    return (
      <div className={`ora-character ${className}`.trim()} aria-hidden="true">
        <CompatibilityCanvas className={className} />
        {className.includes('orathia-phaser') && (
          <span className="orathia-runner-fallback" aria-hidden="true" />
        )}
      </div>
    );
  }
  const sprite = sprites[character.id] ?? noviceAdventurer;
  const activeEffects = effectNames(character.visual_effect);
  const style = { '--character-accent': character.theme_color } as CSSProperties;
  return (
    <div
      className={`ora-character ${className}`.trim()}
      style={style}
      role="img"
      aria-label={label}
      data-character-id={character.id}
    >
      {activeEffects.map((effect) => (
        <img
          key={effect}
          className={`ora-character__effect ora-character__effect--${effect}`}
          src={effects[effect]}
          alt=""
          aria-hidden="true"
          draggable={false}
        />
      ))}
      <img
        className="ora-character__sprite"
        src={sprite}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <CompatibilityCanvas className={className} />
      {className.includes('orathia-phaser') && (
        <span className="orathia-runner-fallback" aria-hidden="true" />
      )}
    </div>
  );
}
