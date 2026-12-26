import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { CharacterEvolutionData } from '../types';
import adventureRunner from '../assets/orathia/characters/v1/adventure-runner.png';
import crimsonGuardian from '../assets/orathia/characters/v1/crimson-guardian.png';
import noviceAdventurer from '../assets/orathia/characters/v1/novice-adventurer.png';
import orathianChampion from '../assets/orathia/characters/v1/orathian-champion.png';
import adventureRunnerAtlas from '../assets/orathia/characters/v2/atlases/adventure-runner.webp';
import crimsonGuardianAtlas from '../assets/orathia/characters/v2/atlases/crimson-guardian.webp';
import noviceAdventurerAtlas from '../assets/orathia/characters/v2/atlases/novice-adventurer.webp';
import orathianChampionAtlas from '../assets/orathia/characters/v2/atlases/orathian-champion.webp';
import goldBodyAura from '../assets/orathia/characters/v1/effects/gold-body-aura.png';
import redFootAura from '../assets/orathia/characters/v1/effects/red-foot-aura.png';
import starGlow from '../assets/orathia/characters/v1/effects/star-glow.png';

export type CharacterAnimationState = 'IDLE' | 'WALK' | 'RUN';
export type CharacterFacing = 'LEFT' | 'RIGHT';

const sprites: Record<string, string> = {
  'novice-adventurer': noviceAdventurer,
  'adventure-runner': adventureRunner,
  'crimson-guardian': crimsonGuardian,
  'orathian-champion': orathianChampion,
};

const atlases: Record<string, string> = {
  'novice-adventurer': noviceAdventurerAtlas,
  'adventure-runner': adventureRunnerAtlas,
  'crimson-guardian': crimsonGuardianAtlas,
  'orathian-champion': orathianChampionAtlas,
};

const effects: Record<string, string> = {
  'red-foot-aura': redFootAura,
  'gold-body-aura': goldBodyAura,
  'star-glow': starGlow,
};

const frameCounts: Record<CharacterAnimationState, number> = {
  IDLE: 4,
  WALK: 6,
  RUN: 6,
};

const frameRates: Record<CharacterAnimationState, number> = {
  IDLE: 4,
  WALK: 8,
  RUN: 11,
};

const sequenceDurationMs = { IDLE: 3000, WALK: 3000, RUN: 4000 } as const;
const travelPercent = 12;

export function idleFrame(elapsedMs: number) {
  return elapsedMs % 2800 >= 2650 ? 2 : 0;
}

function CompatibilityCanvas({ className }: { className: string }) {
  if (!className.includes('you-profile-runner')) return null;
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

function getSequencePosition(elapsed: number) {
  const cycle = elapsed % 10000;
  if (cycle < sequenceDurationMs.IDLE) {
    return { state: 'IDLE' as const, progress: 0, offset: -travelPercent, facing: 'RIGHT' as const };
  }
  if (cycle < sequenceDurationMs.IDLE + sequenceDurationMs.WALK) {
    const progress = (cycle - sequenceDurationMs.IDLE) / sequenceDurationMs.WALK;
    return {
      state: 'WALK' as const,
      progress,
      offset: -travelPercent + progress * travelPercent * 2,
      facing: 'RIGHT' as const,
    };
  }
  const progress = (cycle - sequenceDurationMs.IDLE - sequenceDurationMs.WALK) / sequenceDurationMs.RUN;
  return {
    state: 'RUN' as const,
    progress,
    offset: travelPercent - progress * travelPercent * 2,
    facing: 'LEFT' as const,
  };
}

export function CharacterRenderer({
  character,
  className = '',
  label = 'Current ORA character',
  animation = 'IDLE',
  facing = 'RIGHT',
  animationSpeed = 1,
  autoSequence = false,
}: {
  character: CharacterEvolutionData | null | undefined;
  className?: string;
  label?: string;
  animation?: CharacterAnimationState;
  facing?: CharacterFacing;
  animationSpeed?: number;
  autoSequence?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const actorRef = useRef<HTMLDivElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);
  const spriteRef = useRef<HTMLDivElement>(null);
  const atlas = character ? atlases[character.id] : undefined;
  const sprite = character ? sprites[character.id] ?? noviceAdventurer : undefined;

  useEffect(() => {
    if (!atlas || !rootRef.current || !actorRef.current || !visualRef.current || !spriteRef.current) {
      return undefined;
    }

    const root = rootRef.current;
    const actor = actorRef.current;
    const visual = visualRef.current;
    const frame = spriteRef.current;
    let active = true;
    let visible = true;
    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery?.matches ?? false;
    const startedAt = window.performance.now();
    let requestId: number | null = null;

    const render = (state: CharacterAnimationState, frameIndex: number, offset: number, direction: CharacterFacing) => {
      const row = state === 'IDLE' ? 0 : state === 'WALK' ? 1 : 2;
      const col = Math.min(frameCounts[state] - 1, Math.max(0, frameIndex));
      frame.style.backgroundPosition = `${(col / 5) * 100}% ${(row / 2) * 100}%`;
      visual.style.transform = direction === 'LEFT' ? 'scaleX(-1)' : 'scaleX(1)';
      actor.style.transform = `translateX(${offset}%)`;
      root.dataset.animationState = state;
      root.dataset.facing = direction;
    };

    const renderStatic = () => render(autoSequence ? 'IDLE' : animation, 0, autoSequence ? -travelPercent : 0, autoSequence ? 'RIGHT' : facing);
    const stop = () => {
      if (requestId !== null) {
        window.cancelAnimationFrame(requestId);
        requestId = null;
      }
    };
    const start = () => {
      if (active && requestId === null && document.visibilityState !== 'hidden' && visible && !reducedMotion) {
        requestId = window.requestAnimationFrame(tick);
      }
    };
    const tick = (time: number) => {
      requestId = null;
      if (!active) return;
      if (document.visibilityState === 'hidden' || !visible || reducedMotion) {
        renderStatic();
        return;
      }
      if (autoSequence) {
        const sequence = getSequencePosition(time - startedAt);
        const elapsed = Math.max(0, time - startedAt);
        const frameIndex = sequence.state === 'IDLE' ? idleFrame(elapsed % 10000) : Math.floor((elapsed / 1000) * frameRates[sequence.state]) % frameCounts[sequence.state];
        render(sequence.state, frameIndex, sequence.offset, sequence.facing);
      } else {
        const elapsed = Math.max(0, time - startedAt) * Math.max(0.1, animationSpeed);
        const frameIndex = animation === 'IDLE' ? idleFrame(elapsed) : Math.floor((elapsed / 1000) * frameRates[animation]) % frameCounts[animation];
        render(animation, frameIndex, 0, facing);
      }
      requestId = window.requestAnimationFrame(tick);
    };

    const observer = 'IntersectionObserver' in window ? new window.IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (!visible) {
        stop();
        renderStatic();
      } else {
        start();
      }
    }) : undefined;
    observer?.observe(root);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stop();
        renderStatic();
      } else {
        start();
      }
    };
    const onMotionChange = (event: { matches: boolean }) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        stop();
        renderStatic();
      } else {
        start();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery?.addEventListener?.('change', onMotionChange);
    frame.style.backgroundImage = `url(${atlas})`;
    renderStatic();
    start();
    return () => {
      active = false;
      stop();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener?.('change', onMotionChange);
    };
  }, [animation, animationSpeed, atlas, autoSequence, facing]);

  if (!character) {
    return (
      <div ref={rootRef} className={`ora-character ${className}`.trim()} aria-hidden="true">
        <div ref={actorRef} className="ora-character__actor">
          <div ref={visualRef} className="ora-character__visual">
            <CompatibilityCanvas className={className} />
            {className.includes('orathia-phaser') && <span className="orathia-runner-fallback" aria-hidden="true" />}
          </div>
        </div>
      </div>
    );
  }

  const activeEffects = effectNames(character.visual_effect);
  const style = { '--character-accent': character.theme_color } as CSSProperties;
  return (
    <div
      ref={rootRef}
      className={`ora-character ${className}`.trim()}
      style={style}
      role="img"
      aria-label={label}
      data-character-id={character.id}
      data-animation-state={animation}
      data-facing={facing}
    >
      <div ref={actorRef} className="ora-character__actor">
        <div ref={visualRef} className="ora-character__visual">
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
          {atlas ? (
            <div ref={spriteRef} className="ora-character__sprite" aria-hidden="true" />
          ) : (
            <img className="ora-character__static-sprite" src={sprite} alt="" aria-hidden="true" draggable={false} />
          )}
          <CompatibilityCanvas className={className} />
          {className.includes('orathia-phaser') && <span className="orathia-runner-fallback" aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}
