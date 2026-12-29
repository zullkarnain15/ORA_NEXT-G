import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import type {
  AuraColor,
  AuraSelection,
  AuraType,
  HeadEffectType,
  CharacterEvolutionData,
  TitleData,
} from '../types';
import adventureRunner from '../assets/orathia/characters/v1/adventure-runner.png';
import crimsonGuardian from '../assets/orathia/characters/v1/crimson-guardian.png';
import noviceAdventurer from '../assets/orathia/characters/v1/novice-adventurer.png';
import orathianChampion from '../assets/orathia/characters/v1/orathian-champion.png';
import { TitleRenderer } from './TitleRenderer';
import adventureRunnerAtlas from '../assets/orathia/characters/v2/atlases/adventure-runner.webp';
import crimsonGuardianAtlas from '../assets/orathia/characters/v2/atlases/crimson-guardian.webp';
import noviceAdventurerAtlas from '../assets/orathia/characters/v2/atlases/novice-adventurer.webp';
import orathianChampionAtlas from '../assets/orathia/characters/v2/atlases/orathian-champion.webp';
import auraFlameAtlas from '../assets/orathia/auras/v2/aura-flame-atlas.png';
import auraOrbitAtlas from '../assets/orathia/auras/v2/aura-orbit-atlas.png';
import auraPowerAtlas from '../assets/orathia/auras/v2/aura-power-atlas.png';
import auraSparkleAtlas from '../assets/orathia/auras/v2/aura-sparkle-atlas.png';
import circleShieldBlueAtlas from '../assets/orathia/auras/v2/circle-shield-blue.png';
import circleShieldGoldAtlas from '../assets/orathia/auras/v2/circle-shield-gold.png';
import circleShieldGreenAtlas from '../assets/orathia/auras/v2/circle-shield-green.png';
import circleShieldRedAtlas from '../assets/orathia/auras/v2/circle-shield-red.png';
import haloBlueAtlas from '../assets/orathia/head-effects/halo-blue.png';
import haloGoldAtlas from '../assets/orathia/head-effects/halo-gold.png';
import infernoCrownAtlas from '../assets/orathia/head-effects/crown-inferno.png';
import stormAstralAtlas from '../assets/orathia/auras/v4/storm-astral-tempest.png';
import stormEmeraldAtlas from '../assets/orathia/auras/v4/storm-emerald-tempest.png';
import guardianWingsAtlas from '../assets/orathia/wings/v1/guardian-wings.png';
import emeraldElementalWingsAtlas from '../assets/orathia/wings/v1/emerald-elemental-wings.png';
import frostElementalWingsAtlas from '../assets/orathia/wings/v1/frost-elemental-wings.png';
import divineSeraphimWingsAtlas from '../assets/orathia/wings/v1/divine-seraphim-wings.png';

export type CharacterAnimationState = 'IDLE' | 'WALK' | 'RUN';
export type CharacterFacing = 'LEFT' | 'RIGHT';

const sprites: Record<string, string> = {
  'novice-adventurer': noviceAdventurer,
  'adventure-runner': adventureRunner,
  'crimson-guardian': crimsonGuardian,
  'orathian-champion': orathianChampion,
  'characters/v1/novice-adventurer.png': noviceAdventurer,
  'characters/v1/adventure-runner.png': adventureRunner,
  'characters/v1/crimson-guardian.png': crimsonGuardian,
  'characters/v1/orathian-champion.png': orathianChampion,
};

const atlases: Record<string, string> = {
  'novice-adventurer': noviceAdventurerAtlas,
  'adventure-runner': adventureRunnerAtlas,
  'crimson-guardian': crimsonGuardianAtlas,
  'orathian-champion': orathianChampionAtlas,
  'characters/v1/novice-adventurer.png': noviceAdventurerAtlas,
  'characters/v1/adventure-runner.png': adventureRunnerAtlas,
  'characters/v1/crimson-guardian.png': crimsonGuardianAtlas,
  'characters/v1/orathian-champion.png': orathianChampionAtlas,
};

const auraAtlases: Record<Exclude<AuraType, 'shield'>, string> = {
  flame: auraFlameAtlas,
  orbit: auraOrbitAtlas,
  power: auraPowerAtlas,
  sparkle: auraSparkleAtlas,
};

const circleShieldAtlases: Record<AuraColor, string> = {
  blue: circleShieldBlueAtlas,
  green: circleShieldGreenAtlas,
  red: circleShieldRedAtlas,
  gold: circleShieldGoldAtlas,
};

const headEffectAtlases: Record<HeadEffectType, string> = {
  halo: haloBlueAtlas,
  crown: infernoCrownAtlas,
};

const stormAuraAtlases = {
  green: stormEmeraldAtlas,
  orange: stormAstralAtlas,
};

const wingsAtlases: Record<string, string> = {
  guardian_wings: guardianWingsAtlas,
  emerald_elemental_wings: emeraldElementalWingsAtlas,
  frost_elemental_wings: frostElementalWingsAtlas,
  divine_seraphim_wings: divineSeraphimWingsAtlas,
};

const wingsDefinitions: Record<string, {
  relativeWidth: number;
  sourceMaxVisibleWidthPx: number;
  anchorX: number;
  anchorY: number;
}> = {
  guardian_wings: { relativeWidth: 0.8, sourceMaxVisibleWidthPx: 278, anchorX: 176, anchorY: 205 },
  emerald_elemental_wings: { relativeWidth: 0.9, sourceMaxVisibleWidthPx: 326, anchorX: 176, anchorY: 195 },
  frost_elemental_wings: { relativeWidth: 0.9, sourceMaxVisibleWidthPx: 319, anchorX: 176, anchorY: 210 },
  divine_seraphim_wings: { relativeWidth: 1, sourceMaxVisibleWidthPx: 332, anchorX: 176, anchorY: 185 },
};
const wingsReferenceVisibleWidthInCharacterHeights = 1.6;

type AuraAtlas = {
  url: string;
  columns: number;
  rows: number;
  frameCount: number;
  colorRows: boolean;
  headEffect?: boolean;
};

function auraAtlasFor(layer: AuraSelection): AuraAtlas {
  if (layer.type === 'wings') {
    return {
      url: wingsAtlases[layer.aura_id ?? ''] ?? '',
      columns: 4,
      rows: 3,
      frameCount: 12,
      colorRows: false,
      headEffect: false,
    };
  }
  if (layer.type === 'storm') {
    return {
      url: layer.color === 'orange' ? stormAuraAtlases.orange : stormAuraAtlases.green,
      columns: 4,
      rows: 2,
      frameCount: 8,
      colorRows: false,
      headEffect: false,
    };
  }
  if (layer.type === 'halo' || layer.type === 'crown') {
    return {
      url: layer.type === 'halo' && layer.color === 'gold'
        ? haloGoldAtlas
        : headEffectAtlases[layer.type],
      columns: 6,
      rows: 4,
      frameCount: 24,
      colorRows: false,
      headEffect: true,
    };
  }
  if (layer.type === 'shield') {
    return {
      url: circleShieldAtlases[layer.color as AuraColor],
      columns: 6,
      rows: 4,
      frameCount: 24,
      colorRows: false,
      headEffect: false,
    };
  }
  return {
    url: auraAtlases[layer.type],
    columns: 8,
    rows: 4,
    frameCount: 8,
    colorRows: true,
    headEffect: false,
  };
}

const defaultAuras: Record<string, [AuraSelection, AuraSelection | null]> = {
  'novice-adventurer': [{ type: 'sparkle', color: 'blue' }, null],
  'adventure-runner': [{ type: 'power', color: 'green' }, null],
  'crimson-guardian': [{ type: 'flame', color: 'red' }, null],
  'orathian-champion': [
    { type: 'flame', color: 'gold' },
    { type: 'sparkle', color: 'gold' },
  ],
};

const legacyAuras: Record<string, AuraSelection> = {
  'red-foot-aura': { type: 'flame', color: 'red' },
  'gold-body-aura': { type: 'flame', color: 'gold' },
  'star-glow': { type: 'sparkle', color: 'gold' },
};

const auraPreloadCache = new Set<string>();

function preloadAura(url: string) {
  if (auraPreloadCache.has(url)) return;
  auraPreloadCache.add(url);
  const image = new window.Image();
  image.src = url;
}

function validBodyAura(value: AuraSelection | null | undefined): AuraSelection | null {
  if (
    !value ||
    (value.type !== 'shield' && !(value.type in auraAtlases)) ||
    !['blue', 'green', 'red', 'gold'].includes(value.color)
  ) {
    return null;
  }
  return value;
}

function validPrimaryAura(value: AuraSelection | null | undefined): AuraSelection | null {
  return value?.type === 'storm' ? validStormAura(value) : validBodyAura(value);
}

function validStormAura(value: AuraSelection | null | undefined): AuraSelection | null {
  if (!value || value.type !== 'storm' || !['green', 'orange'].includes(value.color)) {
    return null;
  }
  return value;
}

function validHeadEffect(value: AuraSelection | null | undefined): AuraSelection | null {
  if (
    !value ||
    (value.type !== 'halo' && value.type !== 'crown') ||
    !['blue', 'green', 'red', 'gold'].includes(value.color)
  ) {
    return null;
  }
  return value;
}

function validWings(value: AuraSelection | null | undefined): AuraSelection | null {
  if (!value || value.type !== 'wings' || !value.aura_id || !wingsAtlases[value.aura_id]) {
    return null;
  }
  return value;
}

function resolveAuras(
  character: CharacterEvolutionData | null | undefined,
  explicitAura: AuraSelection | null | undefined,
  explicitSecondaryAura: AuraSelection | null | undefined,
): Array<AuraSelection & { legacyClass?: string }> {
  const oldEffects = (character?.visual_effect ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item in legacyAuras);
  const oldAuraSelections = oldEffects.map((item) => ({
    ...legacyAuras[item],
    legacyClass: `ora-character__effect--${item}`,
  }));
  const fallback = defaultAuras[character?.id ?? ''];
  const primary =
    explicitAura !== undefined
      ? validPrimaryAura(explicitAura)
      : validPrimaryAura(character?.aura) ?? validPrimaryAura(character?.default_aura);
  const primaryBody = primary?.type === 'storm' ? null : primary;
  const secondary =
    explicitSecondaryAura !== undefined
      ? validBodyAura(explicitSecondaryAura)
      : validBodyAura(character?.secondary_aura);
  const selections = explicitAura !== undefined
    ? primaryBody
      ? [{ ...primaryBody }, ...(secondary ? [{ ...secondary }] : [])]
      : []
    : primaryBody
      ? [{ ...primaryBody }, ...(secondary ? [{ ...secondary }] : [])]
      : oldAuraSelections.length
        ? oldAuraSelections
        : fallback
          ? [fallback[0], ...(fallback[1] ? [fallback[1]] : [])]
          : [];
  return selections.filter(
    (selection, index, all) =>
      all.findIndex((item) => item.type === selection.type && item.color === selection.color) === index,
  );
}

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

const homeSequenceDurationMs = { IDLE: 3000, WALK: 3000 } as const;
const characterOpticalOffsetPx = -5;
const auraOpticalOffsetPercent = 6;
const frontVisualDirection: CharacterFacing = 'RIGHT';

// The atlas cells are intentionally roomy, but the generated poses are not
// perfectly centered inside each cell. Keep the artwork intact and compensate
// only for the measured optical-center drift while switching frames.
const spriteFrameOffsetsPercent: Record<string, Partial<Record<CharacterAnimationState, number[]>>> = {
  'novice-adventurer': {
    IDLE: [-1.83, -0.98, -1.86, 0.91],
    WALK: [-1.76, -1.15, -1.05, 0.19, 0.03, 0.48],
    RUN: [-1.96, -0.98, -0.69, 0.06, 0.12, 0.45],
  },
  'adventure-runner': {
    IDLE: [-1.83, -1.93, -1.89, -1.83],
    WALK: [-1.41, -1.5, -1.31, -1.34, -0.66, -0.46],
    RUN: [-1.6, -1.47, -1.05, -0.92, -0.69, -0.56],
  },
  'crimson-guardian': {
    IDLE: [-1.89, -1.37, -1.93, 0.03],
    WALK: [-1.47, -1.18, -0.75, 0.03, 0.35, 0.91],
    RUN: [-1.5, -0.79, -0.49, 0.06, 0.65, 1.04],
  },
  'orathian-champion': {
    IDLE: [-2.09, -2.12, -2.19, -2.16],
    WALK: [-0.98, -1.31, -1.18, -0.79, -0.2, -0.17],
    RUN: [-0.88, -0.92, -0.75, -0.49, -0.56, -0.3],
  },
};

// Center and top of the opaque head silhouette, in atlas-cell percentages.
// Rows follow the sprite atlas (idle, walk, run).
const headAnchors: Record<string, number[][][]> = {
  'novice-adventurer': [
    [[61,11],[55,10],[61,11],[45,11]],
    [[60,8],[57,7],[53,8],[51,8],[50,8],[48,8]],
    [[65,8],[60,9],[56,7],[54,7],[54,9],[53,8]],
  ],
  'adventure-runner': [
    [[61,8],[61,8],[61,8],[61,8]],
    [[60,7],[61,7],[61,7],[58,7],[56,6],[57,6]],
    [[65,9],[65,6],[65,10],[63,9],[63,6],[62,9]],
  ],
  'crimson-guardian': [
    [[61,9],[59,8],[61,9],[50,9]],
    [[60,9],[57,9],[53,9],[53,9],[50,8],[49,8]],
    [[64,8],[61,8],[57,8],[54,6],[52,8],[51,8]],
  ],
  'orathian-champion': [
    [[67,6],[67,6],[67,6],[67,6]],
    [[52,6],[53,6],[53,6],[49,6],[49,6],[47,6]],
    [[59,6],[62,4],[60,6],[56,5],[58,4],[56,6]],
  ],
};

function localOffsetForFacing(offset: number, direction: CharacterFacing) {
  return direction === 'LEFT' ? -offset : offset;
}

function spriteFrameOffsetPercent(
  characterId: string,
  state: CharacterAnimationState,
  frameIndex: number,
) {
  return spriteFrameOffsetsPercent[characterId]?.[state]?.[frameIndex] ?? 0;
}

export function idleFrame(elapsedMs: number) {
  return elapsedMs % 2800 >= 2650 ? 2 : 0;
}

export function homeSequenceFrame(elapsedMs: number) {
  const cycle = Math.max(0, elapsedMs) % (homeSequenceDurationMs.IDLE + homeSequenceDurationMs.WALK);
  if (cycle < homeSequenceDurationMs.IDLE) {
    return { state: 'IDLE' as const, frameIndex: idleFrame(cycle) };
  }
  return {
    state: 'WALK' as const,
    frameIndex: Math.floor((cycle / 1000) * frameRates.WALK) % frameCounts.WALK,
  };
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

export function CharacterRenderer({
  character,
  className = '',
  label = 'Current ORA character',
  animation = 'IDLE',
  facing = 'RIGHT',
  animationSpeed = 1,
  autoSequence = false,
  aura,
  secondaryAura,
  stormAura,
  headEffect,
  wings,
  title,
  animate = true,
}: {
  character: CharacterEvolutionData | null | undefined;
  className?: string;
  label?: string;
  animation?: CharacterAnimationState;
  facing?: CharacterFacing;
  animationSpeed?: number;
  autoSequence?: boolean;
  aura?: AuraSelection | null;
  secondaryAura?: AuraSelection | null;
  stormAura?: AuraSelection | null;
  headEffect?: AuraSelection | null;
  wings?: AuraSelection | null;
  title?: TitleData | null;
  animate?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const actorRef = useRef<HTMLDivElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);
  const spriteRef = useRef<HTMLDivElement>(null);
  const auraRefs = useRef<Array<HTMLDivElement | null>>([]);
  const stormAuraRef = useRef<HTMLDivElement>(null);
  const headEffectRef = useRef<HTMLDivElement>(null);
  const wingsRef = useRef<HTMLDivElement>(null);
  const auraClockRef = useRef<{ key: string; startedAt: number } | null>(null);
  const assetKey = character?.sprite_asset ?? character?.id ?? '';
  const atlas = character ? atlases[assetKey] ?? atlases[character.id] : undefined;
  const sprite = character
    ? sprites[assetKey] ?? sprites[character.id] ?? noviceAdventurer
    : undefined;
  const auraLayers = useMemo(
    () => resolveAuras(character, aura, secondaryAura),
    [aura, character, secondaryAura],
  );
  const headEffectLayer = validHeadEffect(headEffect);
  const stormAuraLayer = validStormAura(stormAura) ?? validStormAura(aura);
  const wingsLayer = validWings(wings);
  const auraKey = auraLayers
    .map(({ type, color, animation_fps, animation_loop, display_scale, opacity, offset_x, offset_y, render_layer }) =>
      `${type}-${color}-${animation_fps ?? 12}-${animation_loop ?? true}-${display_scale ?? 1}-${opacity ?? 1}-${offset_x ?? 0}-${offset_y ?? 0}-${render_layer ?? ''}`,
    )
    .join('|');
  const headEffectKey = headEffectLayer
    ? [
        headEffectLayer.aura_id ?? `${headEffectLayer.type}-${headEffectLayer.color}`,
        headEffectLayer.animation_fps ?? 12,
        headEffectLayer.animation_loop ?? true,
        headEffectLayer.display_scale ?? 1,
        headEffectLayer.opacity ?? 1,
        headEffectLayer.offset_x ?? 0,
        headEffectLayer.offset_y ?? 0,
      ].join('-')
    : 'none';
  const stormAuraKey = stormAuraLayer
    ? [
        stormAuraLayer.aura_id ?? `${stormAuraLayer.type}-${stormAuraLayer.color}`,
        stormAuraLayer.animation_fps ?? 10,
        stormAuraLayer.animation_loop ?? true,
        stormAuraLayer.display_scale ?? 1.1,
        stormAuraLayer.display_width ?? stormAuraLayer.display_scale ?? 1.1,
        stormAuraLayer.display_height ?? stormAuraLayer.display_scale ?? 1.1,
        stormAuraLayer.opacity ?? 0.5,
        stormAuraLayer.offset_x ?? 0,
        stormAuraLayer.offset_y ?? 0,
      ].join('-')
    : 'none';
  const wingsKey = wingsLayer
    ? [
        wingsLayer.aura_id,
        wingsLayer.animation_fps ?? 10,
        wingsLayer.animation_loop ?? true,
        wingsLayer.display_width ?? 1,
        wingsLayer.display_height ?? 1,
        wingsLayer.opacity ?? 1,
        wingsLayer.offset_x ?? 0,
        wingsLayer.offset_y ?? 0,
      ].join('-')
    : 'none';

  useEffect(() => {
    if (!atlas || !rootRef.current || !actorRef.current || !visualRef.current || !spriteRef.current) {
      return undefined;
    }

    const root = rootRef.current;
    const actor = actorRef.current;
    const visual = visualRef.current;
    const frame = spriteRef.current;
    const headFrame = headEffectRef.current;
    const stormFrame = stormAuraRef.current;
    const wingsFrame = wingsRef.current;
    const auraFrames = auraRefs.current.filter((item): item is HTMLDivElement => item !== null);
    let active = true;
    let visible = true;
    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery?.matches ?? false;
    const startedAt = window.performance.now();
    const animationKey = `${auraKey}|storm:${stormAuraKey}|head:${headEffectKey}|wings:${wingsKey}`;
    if (auraClockRef.current?.key !== animationKey) {
      auraClockRef.current = { key: animationKey, startedAt };
    }
    const auraStartedAt = auraClockRef.current.startedAt;
    let requestId: number | null = null;
    let frameOpticalOffsetPercent = 0;
    const opticalOffsetPx = localOffsetForFacing(characterOpticalOffsetPx, frontVisualDirection);

    const render = (state: CharacterAnimationState, frameIndex: number, offset: number, direction: CharacterFacing) => {
      const row = state === 'IDLE' ? 0 : state === 'WALK' ? 1 : 2;
      const col = Math.min(frameCounts[state] - 1, Math.max(0, frameIndex));
      const idleShift = state === 'IDLE' ? -2 : 0;
      const spriteOpticalOffsetPx = opticalOffsetPx + (state === 'IDLE' ? -14 : 0);
      const frameOffsetPercent = spriteFrameOffsetPercent(character!.id, state, col);
      frameOpticalOffsetPercent = frameOffsetPercent;
      frame.style.backgroundPosition = `${(col / 5) * 100}% ${(row / 2) * 100}%`;
      frame.style.transform = state === 'IDLE'
        ? `translate(calc(${frameOffsetPercent + idleShift}% ${spriteOpticalOffsetPx >= 0 ? '+' : '-'} ${Math.abs(spriteOpticalOffsetPx)}px), -2%)`
        : `translateX(calc(${frameOffsetPercent}% ${opticalOffsetPx >= 0 ? '+' : '-'} ${Math.abs(opticalOffsetPx)}px))`;
      visual.style.transform = 'scaleX(1)';
      if (headFrame && headEffectLayer) {
        const [x, y] = headAnchors[character!.id][row][col];
        headFrame.style.left = `calc(${x + frameOffsetPercent + idleShift}% ${spriteOpticalOffsetPx >= 0 ? '+' : '-'} ${Math.abs(spriteOpticalOffsetPx)}px)`;
        headFrame.style.top = `${y - 3 + idleShift}%`;
      }
      actor.style.transform = `translateX(${offset}%)`;
      root.dataset.animationState = state;
      root.dataset.facing = direction;
    };

    const renderAura = (elapsedMs: number, direction: CharacterFacing) => {
      auraFrames.forEach((auraFrame, index) => {
        const layer = auraLayers[index];
        if (!layer) return;
        const atlasDefinition = auraAtlasFor(layer);
        const fps = Math.max(1, Math.min(60, layer.animation_fps ?? 12));
        const frameIndex = Math.floor((Math.max(0, elapsedMs) / 1000) * fps);
        const atlasFrame = layer.animation_loop
          ? frameIndex % atlasDefinition.frameCount
          : Math.min(frameIndex, atlasDefinition.frameCount - 1);
        const col = atlasFrame % atlasDefinition.columns;
        const row = atlasDefinition.colorRows
          ? ['blue', 'green', 'red', 'gold'].indexOf(layer.color)
          : Math.floor(atlasFrame / atlasDefinition.columns);
        auraFrame.style.backgroundImage = `url(${atlasDefinition.url})`;
        auraFrame.style.backgroundSize = `${atlasDefinition.columns * 100}% ${atlasDefinition.rows * 100}%`;
        auraFrame.style.backgroundPosition = `${(col / (atlasDefinition.columns - 1)) * 100}% ${(row / (atlasDefinition.rows - 1)) * 100}%`;
        const offsetPercent = localOffsetForFacing(auraOpticalOffsetPercent, direction) + frameOpticalOffsetPercent;
        const shieldNudge = layer.type === 'shield' ? (direction === 'LEFT' ? 2 : -2) : 0;
        const offsetX = Number(layer.offset_x ?? 0) + shieldNudge + opticalOffsetPx - 10;
        const offsetY = Number(layer.offset_y ?? 0);
        const displayScale = Number(layer.display_scale ?? 1);
        auraFrame.style.transform =
          offsetY === 0 && displayScale === 1 && (layer.offset_x ?? 0) === 0
            ? `translateX(calc(${offsetPercent}% ${offsetX >= 0 ? '+' : '-'} ${Math.abs(offsetX)}px))`
            : `translate(calc(${offsetPercent}% ${offsetX >= 0 ? '+' : '-'} ${Math.abs(offsetX)}px), ${offsetY}px) scale(${displayScale})`;
        auraFrame.style.opacity = String(layer.opacity ?? 1);
        auraFrame.style.zIndex = layer.render_layer === 'above-character' ? '3' : '1';
      });
    };

    const renderHeadEffect = (elapsedMs: number) => {
      if (!headFrame || !headEffectLayer) {
        if (headFrame) headFrame.style.display = 'none';
        return;
      }
      const atlasDefinition = auraAtlasFor(headEffectLayer);
      const fps = Math.max(1, Math.min(60, headEffectLayer.animation_fps ?? 12));
      const frameIndex = Math.floor((Math.max(0, elapsedMs) / 1000) * fps);
      const atlasFrame = headEffectLayer.animation_loop
        ? frameIndex % atlasDefinition.frameCount
        : Math.min(frameIndex, atlasDefinition.frameCount - 1);
      const col = atlasFrame % atlasDefinition.columns;
      const row = Math.floor(atlasFrame / atlasDefinition.columns);
      headFrame.style.display = 'block';
      headFrame.style.backgroundImage = `url(${atlasDefinition.url})`;
      headFrame.style.backgroundSize = `${atlasDefinition.columns * 100}% ${atlasDefinition.rows * 100}%`;
      headFrame.style.backgroundPosition = `${(col / (atlasDefinition.columns - 1)) * 100}% ${(row / (atlasDefinition.rows - 1)) * 100}%`;
      const offsetX = Number(headEffectLayer.offset_x ?? 0);
      const offsetY = Number(headEffectLayer.offset_y ?? 0);
      const displayScale = Number(headEffectLayer.display_scale ?? 1);
      const crown = headEffectLayer.type === 'crown';
      const trimY = offsetY - (crown ? -66 : -80);
      headFrame.style.width = `${(crown ? 30 : 34) * displayScale / (crown ? 0.42 : 0.45)}%`;
      headFrame.style.transform = `translate(calc(-50% + ${offsetX}px), calc(-${crown ? 86 : 72}% + ${trimY}px))`;
      headFrame.style.opacity = String(headEffectLayer.opacity ?? 1);
    };

    const renderStormAura = (elapsedMs: number, direction: CharacterFacing) => {
      if (!stormFrame || !stormAuraLayer) {
        if (stormFrame) stormFrame.style.display = 'none';
        return;
      }
      const atlasDefinition = auraAtlasFor(stormAuraLayer);
      const fps = Math.max(1, Math.min(60, stormAuraLayer.animation_fps ?? 10));
      const frameIndex = Math.floor((Math.max(0, elapsedMs) / 1000) * fps);
      const atlasFrame = stormAuraLayer.animation_loop
        ? frameIndex % atlasDefinition.frameCount
        : Math.min(frameIndex, atlasDefinition.frameCount - 1);
      const col = atlasFrame % atlasDefinition.columns;
      const row = Math.floor(atlasFrame / atlasDefinition.columns);
      stormFrame.style.display = 'block';
      stormFrame.style.backgroundImage = `url(${atlasDefinition.url})`;
      stormFrame.style.backgroundSize = `${atlasDefinition.columns * 100}% ${atlasDefinition.rows * 100}%`;
      stormFrame.style.backgroundPosition = `${(col / (atlasDefinition.columns - 1)) * 100}% ${(row / (atlasDefinition.rows - 1)) * 100}%`;
      const offsetX = Number(stormAuraLayer.offset_x ?? 0) + opticalOffsetPx - 10;
      const offsetY = Number(stormAuraLayer.offset_y ?? 0);
      const displayWidth = Math.min(
        1.2,
        Math.max(1, Number(stormAuraLayer.display_width ?? stormAuraLayer.display_scale ?? 1.1)),
      );
      const displayHeight = Math.min(
        1.4,
        Math.max(1, Number(stormAuraLayer.display_height ?? stormAuraLayer.display_scale ?? 1.1)),
      );
      stormFrame.style.width = `${displayWidth * 100}%`;
      stormFrame.style.height = `${displayHeight * 100}%`;
      stormFrame.style.left = `${(1 - displayWidth) * 50}%`;
      stormFrame.style.top = `${(1 - displayHeight) * 100}%`;
      stormFrame.style.right = 'auto';
      stormFrame.style.bottom = 'auto';
      const offsetPercent = localOffsetForFacing(auraOpticalOffsetPercent, direction) + frameOpticalOffsetPercent;
      stormFrame.style.transform = `translate(calc(${offsetPercent}% ${offsetX >= 0 ? '+' : '-'} ${Math.abs(offsetX)}px), ${offsetY}px)`;
      stormFrame.style.opacity = String(stormAuraLayer.opacity ?? 0.5);
      stormFrame.style.zIndex = '0';
    };

    const renderWings = (elapsedMs: number) => {
      if (!wingsFrame || !wingsLayer) {
        if (wingsFrame) wingsFrame.style.display = 'none';
        return;
      }
      const definition = wingsDefinitions[wingsLayer.aura_id ?? ''];
      const atlasUrl = wingsAtlases[wingsLayer.aura_id ?? ''];
      if (!definition || !atlasUrl) {
        wingsFrame.style.display = 'none';
        return;
      }
      const fps = Math.max(1, Math.min(60, wingsLayer.animation_fps ?? 10));
      const frameIndex = Math.floor((Math.max(0, elapsedMs) / 1000) * fps);
      const atlasFrame = wingsLayer.animation_loop
        ? frameIndex % 12
        : Math.min(frameIndex, 11);
      const col = atlasFrame % 4;
      const row = Math.floor(atlasFrame / 4);
      const bounds = visual.getBoundingClientRect();
      // The sprite cell includes transparent padding; the visible character is approximately 80% of its host width.
      const visibleCharacterHeight = bounds.width ? bounds.width * 0.8 : bounds.height * 0.6;
      const hostWidth = bounds.width || visibleCharacterHeight * 1.25;
      const scale = (visibleCharacterHeight * wingsReferenceVisibleWidthInCharacterHeights
        * definition.relativeWidth / definition.sourceMaxVisibleWidthPx)
        * Number(wingsLayer.display_width ?? 1);
      const width = 352 * scale;
      const height = 352 * scale * Number(wingsLayer.display_height ?? 1);
      const targetX = hostWidth / 2
        + (frameOpticalOffsetPercent / 100) * hostWidth
        + opticalOffsetPx
        + Number(wingsLayer.offset_x ?? 0);
      const targetY = bounds.height * 0.41 + 12 + Number(wingsLayer.offset_y ?? 0);
      wingsFrame.style.display = 'block';
      wingsFrame.style.width = `${width}px`;
      wingsFrame.style.height = `${height}px`;
      wingsFrame.style.left = `${targetX - (definition.anchorX / 352) * width}px`;
      wingsFrame.style.top = `${targetY - (definition.anchorY / 352) * height}px`;
      wingsFrame.style.backgroundImage = `url(${atlasUrl})`;
      wingsFrame.style.backgroundSize = '400% 300%';
      wingsFrame.style.backgroundPosition = `${(col / 3) * 100}% ${(row / 2) * 100}%`;
      wingsFrame.style.opacity = String(wingsLayer.opacity ?? 1);
      wingsFrame.style.zIndex = '0';
    };

    const renderStatic = () => {
      const direction = autoSequence ? 'RIGHT' : facing;
      render(autoSequence ? 'IDLE' : animation, 0, 0, direction);
      renderAura(0, frontVisualDirection);
      renderStormAura(0, frontVisualDirection);
      renderHeadEffect(0);
      renderWings(0);
    };
    const stop = () => {
      if (requestId !== null) {
        window.cancelAnimationFrame(requestId);
        requestId = null;
      }
    };
    const start = () => {
      if (active && animate && requestId === null && document.visibilityState !== 'hidden' && visible && !reducedMotion) {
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
        const sequenceFrame = homeSequenceFrame(time - startedAt);
        render(sequenceFrame.state, sequenceFrame.frameIndex, 0, 'RIGHT');
      } else {
        const elapsed = Math.max(0, time - startedAt) * Math.max(0.1, animationSpeed);
        const frameIndex = animation === 'IDLE' ? idleFrame(elapsed) : Math.floor((elapsed / 1000) * frameRates[animation]) % frameCounts[animation];
        render(animation, frameIndex, 0, facing);
      }
      renderAura(time - auraStartedAt, frontVisualDirection);
      renderStormAura(time - auraStartedAt, frontVisualDirection);
      renderHeadEffect(time - auraStartedAt);
      renderWings(time - auraStartedAt);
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
    auraLayers.forEach((layer) => preloadAura(auraAtlasFor(layer).url));
    if (stormAuraLayer) preloadAura(auraAtlasFor(stormAuraLayer).url);
    if (headEffectLayer) preloadAura(auraAtlasFor(headEffectLayer).url);
    if (wingsLayer?.aura_id && wingsAtlases[wingsLayer.aura_id]) preloadAura(wingsAtlases[wingsLayer.aura_id]);
    renderStatic();
    start();
    return () => {
      active = false;
      stop();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener?.('change', onMotionChange);
    };
  }, [animation, animationSpeed, animate, atlas, autoSequence, auraKey, auraLayers, character, facing, headEffectKey, headEffectLayer, stormAuraKey, stormAuraLayer, wingsKey, wingsLayer]);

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
          <div
            ref={wingsRef}
            className="ora-character__wings"
            data-wings-id={wingsLayer?.aura_id ?? 'none'}
            aria-hidden="true"
          />
          {auraLayers.map((layer, index) => (
            <div
              key={`${layer.type}-${layer.color}`}
              ref={(element) => {
                auraRefs.current[index] = element;
              }}
              className={`ora-character__aura ora-character__aura--${layer.type} ora-character__aura--${layer.color} ora-character__effect${layer.legacyClass ? ` ${layer.legacyClass}` : ''}`}
              data-aura-id={`${layer.type}-${layer.color}`}
              aria-hidden="true"
            />
          ))}
          {stormAuraLayer && (
            <div
              ref={stormAuraRef}
              className="ora-character__aura ora-character__aura--storm ora-character__effect"
              data-storm-aura-id={stormAuraLayer.aura_id ?? `${stormAuraLayer.type}-${stormAuraLayer.color}`}
              aria-hidden="true"
            />
          )}
          <div
            ref={headEffectRef}
            className="ora-character__head-effect"
            data-head-effect-id={headEffectLayer?.aura_id ?? 'none'}
            aria-hidden="true"
          />
          {atlas ? (
            <div ref={spriteRef} className="ora-character__sprite" aria-hidden="true" />
          ) : (
            <img className="ora-character__static-sprite" src={sprite} alt="" aria-hidden="true" draggable={false} />
          )}
          <CompatibilityCanvas className={className} />
          {className.includes('orathia-phaser') && <span className="orathia-runner-fallback" aria-hidden="true" />}
        </div>
      </div>
      {title && <TitleRenderer title={title} mode="character" />}
    </div>
  );
}
