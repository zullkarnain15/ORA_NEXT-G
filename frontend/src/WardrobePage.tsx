import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api';
import type {
  AuraColor,
  AuraOption,
  AuraSelection,
  AuraType,
  CharacterState,
  CosmeticColor,
  TitleData,
  TitleState,
} from './types';
import { AURA_COLORS } from './types';
import auraFlameAtlas from './assets/orathia/auras/v2/aura-flame-atlas.png';
import auraOrbitAtlas from './assets/orathia/auras/v2/aura-orbit-atlas.png';
import auraPowerAtlas from './assets/orathia/auras/v2/aura-power-atlas.png';
import auraSparkleAtlas from './assets/orathia/auras/v2/aura-sparkle-atlas.png';
import circleShieldBlueAtlas from './assets/orathia/auras/v2/circle-shield-blue.png';
import circleShieldGoldAtlas from './assets/orathia/auras/v2/circle-shield-gold.png';
import circleShieldGreenAtlas from './assets/orathia/auras/v2/circle-shield-green.png';
import circleShieldRedAtlas from './assets/orathia/auras/v2/circle-shield-red.png';
import haloBlueAtlas from './assets/orathia/head-effects/halo-blue.png';
import haloGoldAtlas from './assets/orathia/head-effects/halo-gold.png';
import infernoCrownAtlas from './assets/orathia/head-effects/crown-inferno.png';
import stormAstralAtlas from './assets/orathia/auras/v4/storm-astral-tempest.png';
import stormEmeraldAtlas from './assets/orathia/auras/v4/storm-emerald-tempest.png';
import guardianWingsAtlas from './assets/orathia/wings/v1/guardian-wings.png';
import emeraldElementalWingsAtlas from './assets/orathia/wings/v1/emerald-elemental-wings.png';
import frostElementalWingsAtlas from './assets/orathia/wings/v1/frost-elemental-wings.png';
import divineSeraphimWingsAtlas from './assets/orathia/wings/v1/divine-seraphim-wings.png';
import {
  CharacterRenderer,
  type CharacterAnimationState,
} from './ui/CharacterRenderer';
import { PixelButton, Status } from './ui/Pixel';
import { TitleRenderer } from './ui/TitleRenderer';

type AuraSlot = 'primary' | 'secondary' | 'head' | 'wings';
type AuraFilter = 'all' | Exclude<CosmeticColor, 'default'>;
type SheetTarget = AuraSlot | null;
type TitleFilter = 'all' | 'owned' | 'locked';

const auraAtlases: Record<Exclude<AuraType, 'shield'>, string> = {
  flame: auraFlameAtlas,
  power: auraPowerAtlas,
  orbit: auraOrbitAtlas,
  sparkle: auraSparkleAtlas,
};

const circleShieldAtlases: Record<AuraColor, string> = {
  blue: circleShieldBlueAtlas,
  green: circleShieldGreenAtlas,
  red: circleShieldRedAtlas,
  gold: circleShieldGoldAtlas,
};

const headEffectAtlases = {
  haloBlue: haloBlueAtlas,
  haloGold: haloGoldAtlas,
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

const colorLabels: Record<AuraFilter, string> = {
  all: 'ALL',
  blue: 'BLUE',
  green: 'GREEN',
  red: 'RED',
  gold: 'GOLD',
  orange: 'ORANGE',
};

const cosmeticFilterColors = ['blue', 'green', 'red', 'gold', 'orange'] as const;

const circleShieldNames: Record<AuraColor, string> = {
  blue: 'TIDAL AEGIS',
  green: 'VERDANT AEGIS',
  red: 'INFERNO AEGIS',
  gold: 'DIVINE AEGIS',
};

function auraAtlasFor(aura: AuraSelection) {
  if (aura.type === 'wings') return wingsAtlases[aura.aura_id ?? ''];
  if (aura.type === 'halo') {
    return aura.color === 'gold' ? headEffectAtlases.haloGold : headEffectAtlases.haloBlue;
  }
  if (aura.type === 'crown') return headEffectAtlases.crown;
  if (aura.type === 'storm') return stormAuraAtlases[aura.color === 'orange' ? 'orange' : 'green'];
  return aura.type === 'shield'
    ? circleShieldAtlases[aura.color as AuraColor]
    : auraAtlases[aura.type];
}

function auraId(aura: AuraSelection | null | undefined) {
  return aura ? aura.aura_id ?? `${aura.type}-${aura.color}` : 'none';
}

function auraName(aura: AuraSelection | null | undefined) {
  if (!aura) return 'NO AURA';
  if (aura.name) return aura.name.toUpperCase();
  return aura.type === 'shield'
    ? circleShieldNames[aura.color as AuraColor]
    : `${aura.color} ${aura.type}`.toUpperCase();
}

function AuraThumbnail({
  aura,
  label,
}: {
  aura: AuraSelection | null | undefined;
  label: string;
}) {
  if (!aura) {
    return (
      <span
        className="wardrobe-aura-thumbnail is-none"
        aria-label={label}
        role="img"
      >
        ∅
      </span>
    );
  }

  const colorIndex = AURA_COLORS.indexOf(aura.color as AuraColor);
  const headEffect = aura.type === 'halo' || aura.type === 'crown';
  const stormAura = aura.type === 'storm';
  const wings = aura.type === 'wings';
  return (
    <span
      className={`wardrobe-aura-thumbnail is-${aura.type}`}
      role="img"
      aria-label={label}
      style={{
        backgroundImage: `url(${auraAtlasFor(aura)})`,
        backgroundPosition:
          aura.type === 'shield' || headEffect || stormAura || wings
            ? '0% 0%'
            : `0% ${(colorIndex / (AURA_COLORS.length - 1)) * 100}%`,
        backgroundSize: wings
          ? '400% 300%'
          : stormAura
          ? '400% 200%'
          : aura.type === 'shield' || headEffect
            ? '600% 400%'
            : '800% 400%',
      }}
    />
  );
}

function AuraOptionTile({
  option,
  selected,
  equipped,
  disabled,
  onSelect,
}: {
  option: AuraOption;
  selected: boolean;
  equipped: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const stateLabel =
    selected && equipped
      ? 'EQUIPPED · SELECTED'
      : selected
        ? 'SELECTED'
        : equipped
          ? 'EQUIPPED'
          : option.unlocked
            ? 'UNLOCKED'
            : option.active === false
              ? 'INACTIVE'
              : option.required_level
                ? `LOCKED · LV ${option.required_level}`
                : 'LOCKED';

  return (
    <button
      type="button"
      className={`wardrobe-aura-option${selected ? ' is-selected' : ''}${equipped ? ' is-equipped' : ''}${!option.unlocked ? ' is-locked' : ''}`}
      disabled={disabled || !option.unlocked || option.active === false}
      onClick={onSelect}
      aria-label={`${option.label}, ${stateLabel}`}
      aria-pressed={selected}
    >
      <AuraThumbnail
        aura={option}
        label={`${option.label} thumbnail`}
      />
      <span className="wardrobe-aura-option-name">{option.label}</span>
      <span className="wardrobe-aura-option-state">{stateLabel}</span>
    </button>
  );
}

export function WardrobePage({
  initialCharacter,
  onCharacterChange,
  initialTitle,
  onTitleChange = () => undefined,
}: {
  initialCharacter?: CharacterState;
  onCharacterChange: (character: CharacterState) => void;
  initialTitle?: TitleState;
  onTitleChange?: (title: TitleState) => void;
}) {
  const initialPrimaryAura =
    initialCharacter?.primary_aura ??
    initialCharacter?.equipped_aura ??
    initialCharacter?.equipped_storm_aura ??
    null;
  const initialHeadAccessory =
    initialCharacter?.head_accessory ?? initialCharacter?.equipped_head_effect ?? null;
  const [character, setCharacter] = useState<CharacterState | undefined>(
    initialCharacter,
  );
  const [loading, setLoading] = useState(!initialCharacter);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [titleState, setTitleState] = useState<TitleState | undefined>(initialTitle);
  const [previewTitle, setPreviewTitle] = useState<TitleData | null | undefined>(
    initialTitle?.active_title ?? null,
  );
  const [titleSheetOpen, setTitleSheetOpen] = useState(false);
  const [titleFilter, setTitleFilter] = useState<TitleFilter>('all');
  const [titleFamilyFilter, setTitleFamilyFilter] = useState('ALL');
  const [titleSnapshot, setTitleSnapshot] = useState<TitleData | null>(null);
  const [previewAnimation, setPreviewAnimation] =
    useState<CharacterAnimationState>('IDLE');
  const [previewCharacterId, setPreviewCharacterId] = useState(
    initialCharacter?.current.id ?? '',
  );
  const [previewAura, setPreviewAura] = useState<
    AuraSelection | null | undefined
  >(initialPrimaryAura);
  const [previewSecondaryAura, setPreviewSecondaryAura] = useState<
    AuraSelection | null | undefined
  >(initialCharacter?.secondary_aura);
  const [previewHeadEffect, setPreviewHeadEffect] = useState<
    AuraSelection | null | undefined
  >(initialHeadAccessory);
  const [previewWings, setPreviewWings] = useState<
    AuraSelection | null | undefined
  >(initialCharacter?.wings ?? initialCharacter?.equipped_wings);
  const [sheetTarget, setSheetTarget] = useState<SheetTarget>(null);
  const [sheetFilter, setSheetFilter] = useState<AuraFilter>('all');
  const [sheetSnapshot, setSheetSnapshot] = useState<{
    characterId: string;
    aura: AuraSelection | null;
    secondaryAura: AuraSelection | null;
    headEffect: AuraSelection | null;
    wings: AuraSelection | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void api
      .wardrobe()
      .then((result) => {
        if (!active) return;
        setCharacter(result.data);
        setPreviewCharacterId(result.data.current.id);
        setPreviewAura(
          result.data.primary_aura ??
            result.data.equipped_aura ??
            result.data.equipped_storm_aura ??
            null,
        );
        setPreviewSecondaryAura(result.data.secondary_aura);
        setPreviewHeadEffect(
          result.data.head_accessory ?? result.data.equipped_head_effect ?? null,
        );
        setPreviewWings(result.data.wings ?? result.data.equipped_wings ?? null);
        onCharacterChange(result.data);
      })
      .catch(() => {
        if (active) setError('Unable to load your wardrobe.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onCharacterChange]);

  useEffect(() => {
    let active = true;
    const request = api.titles?.();
    if (!request) {
      return () => {
        active = false;
      };
    }
    void request
      .then((result) => {
        if (!active) return;
        setTitleState(result.data);
        setPreviewTitle(result.data.active_title);
        onTitleChange(result.data);
      })
      .catch(() => {
        if (active) setError('Unable to load your title collection.');
      });
    return () => {
      active = false;
    };
  }, [onTitleChange]);

  useEffect(() => {
    if (!sheetTarget) return undefined;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (sheetSnapshot) {
        setPreviewCharacterId(sheetSnapshot.characterId);
        setPreviewAura(sheetSnapshot.aura);
        setPreviewSecondaryAura(sheetSnapshot.secondaryAura);
        setPreviewHeadEffect(sheetSnapshot.headEffect);
        setPreviewWings(sheetSnapshot.wings);
      }
      setSheetTarget(null);
      setSheetSnapshot(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [sheetSnapshot, sheetTarget]);

  function currentAura() {
    return previewAura === undefined
      ? (character?.primary_aura ?? character?.equipped_aura ?? character?.equipped_storm_aura ?? null)
      : previewAura;
  }

  function currentSecondaryAura() {
    return previewSecondaryAura === undefined
      ? (character?.secondary_aura ?? null)
      : previewSecondaryAura;
  }

  function currentHeadEffect() {
    return previewHeadEffect === undefined
      ? (character?.head_accessory ?? character?.equipped_head_effect ?? null)
      : previewHeadEffect;
  }

  function currentWings() {
    return previewWings === undefined
      ? (character?.wings ?? character?.equipped_wings ?? null)
      : previewWings;
  }

  function currentTitle() {
    return previewTitle === undefined
      ? (titleState?.active_title ?? null)
      : previewTitle;
  }

  function selectedCharacter() {
    return (
      character?.collection.find((item) => item.id === previewCharacterId) ??
      character?.current
    );
  }

  function openAuraSheet(target: AuraSlot) {
    if (!character || character.mode !== 'CUSTOM' || busy) return;
    setSheetSnapshot({
      characterId: previewCharacterId || character.current.id,
      aura: currentAura(),
      secondaryAura: currentSecondaryAura(),
      headEffect: currentHeadEffect(),
      wings: currentWings(),
    });
    setSheetFilter('all');
    setSheetTarget(target);
  }

  function cancelAuraSheet() {
    if (sheetSnapshot) {
      setPreviewCharacterId(sheetSnapshot.characterId);
      setPreviewAura(sheetSnapshot.aura);
      setPreviewSecondaryAura(sheetSnapshot.secondaryAura);
      setPreviewHeadEffect(sheetSnapshot.headEffect);
      setPreviewWings(sheetSnapshot.wings);
    }
    setSheetTarget(null);
    setSheetSnapshot(null);
  }

  async function choose(
    mode: 'AUTO' | 'CUSTOM',
    characterId?: string,
    options: { persistAuras?: boolean } = {},
  ) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const primary = currentAura();
      const secondary = currentSecondaryAura();
      const headEffect = currentHeadEffect();
      const wings = currentWings();
      const result = await api.equipCharacter({
        mode,
        character_id: characterId,
        ...(mode === 'CUSTOM' && options.persistAuras
          ? {
              primary_aura_id: primary?.aura_id ?? null,
              secondary_aura_id: secondary?.aura_id ?? null,
              head_accessory_id: headEffect?.aura_id ?? null,
              wings_id: wings?.aura_id ?? null,
            }
          : {}),
      });
      setCharacter(result.data);
      setPreviewCharacterId(result.data.current.id);
      setPreviewAura(
        result.data.primary_aura ??
          result.data.equipped_aura ??
          result.data.equipped_storm_aura ??
          null,
      );
      setPreviewSecondaryAura(result.data.secondary_aura);
      setPreviewHeadEffect(
        result.data.head_accessory ?? result.data.equipped_head_effect ?? null,
      );
      setPreviewWings(result.data.wings ?? result.data.equipped_wings ?? null);
      onCharacterChange(result.data);
      setMessage(
        mode === 'AUTO' ? 'Auto Evolution equipped.' : 'Character equipped.',
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to equip character.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmAuraSheet() {
    if (!character || !sheetTarget) return;
    await choose('CUSTOM', previewCharacterId || character.current.id, {
      persistAuras: true,
    });
    setSheetTarget(null);
    setSheetSnapshot(null);
  }

  function selectAura(option: AuraSelection | null) {
    if (sheetTarget === 'primary') setPreviewAura(option);
    if (sheetTarget === 'secondary') setPreviewSecondaryAura(option);
    if (sheetTarget === 'head') setPreviewHeadEffect(option);
    if (sheetTarget === 'wings') setPreviewWings(option);
  }

  function openTitleSheet() {
    if (busy || character?.mode !== 'CUSTOM') return;
    setTitleSnapshot(currentTitle());
    setTitleFilter('all');
    setTitleFamilyFilter('ALL');
    setTitleSheetOpen(true);
  }

  function cancelTitleSheet() {
    setPreviewTitle(titleSnapshot);
    setTitleSheetOpen(false);
    setTitleSnapshot(null);
  }

  async function confirmTitleSheet() {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api.equipTitle(currentTitle()?.title_id ?? null);
      setTitleState(result.data);
      setPreviewTitle(result.data.active_title);
      onTitleChange(result.data);
      setMessage(result.data.active_title ? 'Title equipped.' : 'Title unequipped.');
      setTitleSheetOpen(false);
      setTitleSnapshot(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to equip title.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Status kind="loading">Loading wardrobe...</Status>;
  if (!character)
    return <Status kind="error">Unable to load your wardrobe.</Status>;

  const primaryAura = currentAura();
  const secondaryAura = currentSecondaryAura();
  const headEffect = currentHeadEffect();
  const wings = currentWings();
  const previewCharacter =
    character.mode === 'AUTO' ? character.current : selectedCharacter();
  const previewSecondary =
    character.mode === 'AUTO' ? character.secondary_aura : secondaryAura;
  const primaryAuraCatalog = character.primary_aura_catalog ?? character.aura_catalog;
  const secondaryAuraCatalog = character.secondary_aura_catalog ?? [];
  const headAccessoryCatalog =
    character.head_accessory_catalog ?? character.head_effect_catalog ?? [];
  const wingsCatalog = character.wings_catalog ?? [];
  const sheetCatalog = sheetTarget === 'head'
    ? headAccessoryCatalog
    : sheetTarget === 'secondary'
      ? secondaryAuraCatalog
      : sheetTarget === 'wings'
        ? wingsCatalog
        : primaryAuraCatalog;
  const filteredAuras = sheetCatalog.filter(
    (item) => sheetFilter === 'all' || item.color === sheetFilter,
  );
  const activeSheetAura =
    sheetTarget === 'primary'
      ? primaryAura
      : sheetTarget === 'secondary'
        ? secondaryAura
        : sheetTarget === 'head'
          ? headEffect
          : wings;
  const equippedSheetAura =
    sheetTarget === 'primary'
      ? character.primary_aura ?? character.equipped_aura ?? character.equipped_storm_aura ?? null
      : sheetTarget === 'secondary'
        ? character.secondary_aura
        : sheetTarget === 'head'
          ? character.head_accessory ?? character.equipped_head_effect ?? null
          : character.wings ?? character.equipped_wings ?? null;
  const selectedCharacterValue = previewCharacter?.id ?? character.current.id;

  return (
    <div className="wardrobe-page">
      <header className="wardrobe-header">
        <div>
          <p className="orathia-eyebrow">CHARACTER COLLECTION</p>
          <h1>WARDROBE</h1>
          <p>Choose the look that follows your ORA journey.</p>
        </div>
        <Link className="pixel-button secondary" to="/profile">
          BACK TO YOU
        </Link>
      </header>

      {error && <Status kind="error">{error}</Status>}
      {message && <Status kind="empty">{message}</Status>}

      <section
        className="wardrobe-preview ora-pixel-frame"
        aria-labelledby="wardrobe-preview-title"
      >
        <div className="wardrobe-preview-character">
          <CharacterRenderer
            character={previewCharacter}
            label={`${previewCharacter?.name ?? 'Current'} character preview`}
            animation={previewAnimation}
            aura={primaryAura}
            secondaryAura={previewSecondary}
            headEffect={headEffect}
            wings={wings}
            title={currentTitle()}
          />
        </div>
        <div className="wardrobe-preview-copy">
          <p className="orathia-eyebrow">CURRENT LOOK</p>
          <h2 id="wardrobe-preview-title">{previewCharacter?.name}</h2>
          <p id="wardrobe-character-help">
            LEVEL {character.level} ·{' '}
            {character.mode === 'AUTO' ? 'AUTO EVOLUTION' : 'CUSTOM COSTUME'}
          </p>
          {character.current.fallback && (
            <small>
              Current costume is unavailable. Showing your latest available
              evolution.
            </small>
          )}
        </div>
        <div
          className="wardrobe-animation-selector"
          role="group"
          aria-label="Animation preview"
        >
          {(['IDLE', 'WALK', 'RUN'] as const).map((state) => (
            <PixelButton
              key={state}
              secondary={previewAnimation !== state}
              onClick={() => setPreviewAnimation(state)}
            >
              {state}
            </PixelButton>
          ))}
        </div>
      </section>

      <section className="wardrobe-title-section ora-pixel-frame" aria-labelledby="wardrobe-title-heading">
        <div className="wardrobe-section-heading">
          <div>
            <p className="orathia-eyebrow">RPG IDENTITY</p>
            <h2 id="wardrobe-title-heading">TITLE COLLECTION</h2>
            <p>Static titles appear in your identity HUD and below your character&apos;s feet.</p>
          </div>
          <span className="wardrobe-counter">{titleState?.owned_count ?? 0} / {titleState?.catalog.length ?? 0}</span>
        </div>
        <div className="wardrobe-title-card">
          <div className="wardrobe-title-preview">
            {currentTitle() ? <TitleRenderer title={currentTitle()} mode="standalone" /> : <span className="wardrobe-title-none">NO ACTIVE TITLE</span>}
          </div>
          <div className="wardrobe-title-copy">
            <span className="wardrobe-aura-slot-label">ACTIVE TITLE</span>
            <strong>{currentTitle()?.name ?? 'NO TITLE EQUIPPED'}</strong>
            <small>{character.mode === 'AUTO' ? 'AVAILABLE IN CUSTOM MODE' : currentTitle()?.rarity ?? 'OPTIONAL'}</small>
          </div>
          <PixelButton secondary disabled={busy || character.mode !== 'CUSTOM' || !titleState} onClick={openTitleSheet}>
            {character.mode === 'CUSTOM' ? 'CHANGE TITLE' : 'CUSTOM ONLY'}
          </PixelButton>
        </div>
        <div className="wardrobe-upcoming-grid" aria-label="Upcoming cosmetic categories">
          <span>AVATAR FRAME <small>UPCOMING</small></span>
        </div>
      </section>

      <section
        className="wardrobe-auras ora-pixel-frame"
        aria-labelledby="wardrobe-aura-title"
      >
        <div className="wardrobe-section-heading">
          <div>
            <p className="orathia-eyebrow">COSMETIC EQUIPMENT</p>
            <h2 id="wardrobe-aura-title">CUSTOMIZE LOOK</h2>
            <p>
              Equip one optional cosmetic in each slot. AUTO follows your
              evolution tier.
            </p>
          </div>
          <span className="wardrobe-counter">
            {[
              ...primaryAuraCatalog,
              ...secondaryAuraCatalog,
              ...headAccessoryCatalog,
              ...wingsCatalog,
            ].filter((item) => item.unlocked).length}{' '}/{' '}
            {primaryAuraCatalog.length + secondaryAuraCatalog.length + headAccessoryCatalog.length + wingsCatalog.length}
          </span>
        </div>
        <div className="wardrobe-aura-slots">
          {(
            [
              ['primary', 'PRIMARY AURA', primaryAura],
              ['secondary', 'SECONDARY AURA', secondaryAura],
              ['head', 'HALO & CROWN', headEffect],
              ['wings', 'WINGS', wings],
            ] as const
          ).map(([slot, label, aura]) => (
            <div className="wardrobe-aura-slot" key={slot}>
              <AuraThumbnail aura={aura} label={`${label} thumbnail`} />
              <div className="wardrobe-aura-slot-copy">
                <span className="wardrobe-aura-slot-label">{label}</span>
                <strong>{auraName(aura)}</strong>
                <small>
                  {character.mode === 'AUTO'
                    ? 'AUTO EVOLUTION'
                    : aura
                      ? 'EQUIPPED'
                      : 'EMPTY SLOT'}
                </small>
              </div>
              <PixelButton
                secondary
                disabled={busy || character.mode !== 'CUSTOM'}
                onClick={() => openAuraSheet(slot)}
              >
                {character.mode === 'CUSTOM' ? 'CHANGE' : 'CUSTOM ONLY'}
              </PixelButton>
            </div>
          ))}
        </div>
      </section>

      <section
        className="wardrobe-mode ora-pixel-frame"
        aria-labelledby="wardrobe-mode-title"
      >
        <div>
          <p className="orathia-eyebrow">EQUIP MODE</p>
          <h2 id="wardrobe-mode-title">HOW SHOULD YOU EVOLVE?</h2>
        </div>
        <div
          className="wardrobe-mode-actions"
          role="group"
          aria-label="Character equip mode"
        >
          <PixelButton
            secondary={character.mode !== 'AUTO'}
            className={character.mode === 'AUTO' ? 'wardrobe-mode-option is-selected' : 'wardrobe-mode-option'}
            ariaPressed={character.mode === 'AUTO'}
            disabled={busy}
            onClick={() => void choose('AUTO')}
          >
            AUTO EVOLUTION
          </PixelButton>
          <PixelButton
            secondary={character.mode !== 'CUSTOM'}
            className={character.mode === 'CUSTOM' ? 'wardrobe-mode-option is-selected' : 'wardrobe-mode-option'}
            ariaPressed={character.mode === 'CUSTOM'}
            disabled={busy}
            onClick={() => void choose('CUSTOM', selectedCharacterValue)}
          >
            CUSTOM COSTUME
          </PixelButton>
        </div>
      </section>

      <section
        className="wardrobe-collection"
        aria-labelledby="wardrobe-collection-title"
      >
        <div className="wardrobe-section-heading">
          <div>
            <p className="orathia-eyebrow">YOUR COLLECTION</p>
            <h2 id="wardrobe-collection-title">CHARACTER SELECT</h2>
          </div>
          <span className="wardrobe-counter">
            {character.unlocked_count} / {character.collection.length}
          </span>
        </div>
        <div className="wardrobe-character-picker ora-pixel-frame">
          <label htmlFor="wardrobe-character-select">
            CHOOSE YOUR EVOLUTION
          </label>
          <select
            id="wardrobe-character-select"
            value={selectedCharacterValue}
            disabled={busy || character.mode === 'AUTO'}
            aria-describedby="wardrobe-character-help"
            onChange={(event) => setPreviewCharacterId(event.target.value)}
          >
            {character.collection.map((item) => (
              <option
                key={item.id}
                value={item.id}
                disabled={!item.unlocked || !item.enabled}
              >
                {item.name} · {item.unlocked ? `unlocked from level ${item.min_level}` : `requires level ${item.min_level}`} · {item.equipped ? 'EQUIPPED' : item.unlocked ? 'UNLOCKED' : 'LOCKED'}
              </option>
            ))}
          </select>
          <p>
            {character.mode === 'AUTO'
              ? 'Switch to CUSTOM COSTUME to choose a character.'
              : 'Unlocked characters preview instantly. Equip to save the selection.'}
          </p>
          <div className="wardrobe-character-status-list" aria-label="Evolution unlock status">
            {character.collection.map((item) => (
              <span className={item.unlocked ? 'is-unlocked' : 'is-locked'} key={`${item.id}-status`}>
                <strong>{item.name}</strong>
                <small>
                  {item.equipped ? 'EQUIPPED' : item.unlocked ? 'UNLOCKED' : `LOCKED · LEVEL ${item.min_level}`}
                </small>
              </span>
            ))}
          </div>
          <PixelButton
            disabled={
              busy ||
              character.mode === 'AUTO' ||
              selectedCharacterValue === character.current.id
            }
            onClick={() => void choose('CUSTOM', selectedCharacterValue)}
          >
            EQUIP SELECTED CHARACTER
          </PixelButton>
        </div>
      </section>

      {sheetTarget && (
        <div
          className="wardrobe-sheet-layer"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) cancelAuraSheet();
          }}
        >
          <section
            className={`wardrobe-aura-sheet${sheetTarget === 'head' ? ' is-head-accessory-sheet' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="wardrobe-aura-sheet-title"
          >
            <div className="wardrobe-sheet-handle" aria-hidden="true" />
            <div className="wardrobe-sheet-heading">
              <div>
                <p className="orathia-eyebrow">
                  {sheetTarget === 'primary'
                    ? 'PRIMARY SLOT'
                    : sheetTarget === 'secondary'
                      ? 'SECONDARY SLOT'
                      : sheetTarget === 'head'
                        ? 'HEAD ACCESSORY SLOT'
                        : 'WINGS SLOT'}
                </p>
                <h2 id="wardrobe-aura-sheet-title">
                  {sheetTarget === 'head'
                    ? 'CHANGE HALO & CROWN'
                    : sheetTarget === 'secondary'
                      ? 'CHANGE SECONDARY AURA'
                      : sheetTarget === 'wings'
                        ? 'CHANGE WINGS'
                        : 'CHANGE PRIMARY AURA'}
                </h2>
                <p>Tap an unlocked cosmetic to preview it on your character.</p>
              </div>
              <button
                type="button"
                className="wardrobe-sheet-close"
                onClick={cancelAuraSheet}
                aria-label="Close aura selector"
              >
                ×
              </button>
            </div>

            <div
              className="wardrobe-aura-filters"
              role="group"
              aria-label="Aura color filter"
            >
              {(['all', ...cosmeticFilterColors] as AuraFilter[]).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  className={sheetFilter === filter ? 'is-active' : ''}
                  aria-pressed={sheetFilter === filter}
                  onClick={() => setSheetFilter(filter)}
                >
                  {colorLabels[filter]}
                </button>
              ))}
            </div>

            <div className="wardrobe-aura-sheet-scroll">
              <div className="wardrobe-aura-option-grid">
                <button
                  type="button"
                  className={`wardrobe-aura-option${activeSheetAura === null ? ' is-selected' : ''}${equippedSheetAura === null ? ' is-equipped' : ''}`}
                  disabled={busy}
                  onClick={() => selectAura(null)}
                  aria-label={`No ${sheetTarget === 'wings' ? 'wings' : 'aura'}, ${activeSheetAura === null ? 'selected' : 'available'}`}
                  aria-pressed={activeSheetAura === null}
                >
                  <AuraThumbnail aura={null} label="No Aura thumbnail" />
                  <span className="wardrobe-aura-option-name">
                    {sheetTarget === 'head'
                      ? 'NO HEAD ACCESSORY'
                      : sheetTarget === 'wings'
                        ? 'NO WINGS'
                        : 'NO AURA'}
                  </span>
                  <span className="wardrobe-aura-option-state">
                    {activeSheetAura === null
                      ? 'SELECTED'
                      : equippedSheetAura === null
                        ? 'EQUIPPED'
                        : 'UNLOCKED'}
                  </span>
                </button>
                {filteredAuras.map((option) => (
                  <AuraOptionTile
                    key={option.id}
                    option={option}
                    selected={auraId(activeSheetAura) === option.id}
                    equipped={auraId(equippedSheetAura) === option.id}
                    disabled={busy}
                    onSelect={() =>
                      selectAura(option)
                    }
                  />
                ))}
              </div>
            </div>

            <div className="wardrobe-sheet-actions">
              <button
                type="button"
                className="pixel-button secondary"
                disabled={busy}
                onClick={cancelAuraSheet}
              >
                CANCEL
              </button>
              <button
                type="button"
                className="pixel-button"
                disabled={busy}
                onClick={() => void confirmAuraSheet()}
              >
                {busy ? 'SAVING...' : 'CONFIRM SELECTION'}
              </button>
            </div>
          </section>
        </div>
      )}

      {titleSheetOpen && titleState && (
        <div className="wardrobe-sheet-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) cancelTitleSheet(); }}>
          <section className="wardrobe-aura-sheet wardrobe-title-sheet" role="dialog" aria-modal="true" aria-labelledby="wardrobe-title-sheet-heading">
            <div className="wardrobe-sheet-handle" aria-hidden="true" />
            <div className="wardrobe-sheet-heading">
              <div>
                <p className="orathia-eyebrow">TITLE SLOT</p>
                <h2 id="wardrobe-title-sheet-heading">CHANGE TITLE</h2>
                <p>Titles are static and use the same active identity everywhere.</p>
              </div>
              <button type="button" className="wardrobe-sheet-close" onClick={cancelTitleSheet} aria-label="Close title selector">×</button>
            </div>
            <div className="wardrobe-aura-filters" role="group" aria-label="Title ownership filter">
              {(['all', 'owned', 'locked'] as TitleFilter[]).map((filter) => (
                <button key={filter} type="button" className={titleFilter === filter ? 'is-active' : ''} aria-pressed={titleFilter === filter} onClick={() => setTitleFilter(filter)}>{filter.toUpperCase()}</button>
              ))}
            </div>
            <div className="wardrobe-title-family-filters" role="group" aria-label="Title family filter">
              {['ALL', 'CLASSIC', 'ROYAL', 'ELEMENTAL'].map((family) => (
                <button key={family} type="button" className={titleFamilyFilter === family ? 'is-active' : ''} aria-pressed={titleFamilyFilter === family} onClick={() => setTitleFamilyFilter(family)}>{family}</button>
              ))}
            </div>
            <div className="wardrobe-aura-sheet-scroll">
              <div className="wardrobe-title-grid">
                <button type="button" className={`wardrobe-title-option${currentTitle() === null ? ' is-selected' : ''}${!currentTitle() ? ' is-equipped' : ''}`} onClick={() => setPreviewTitle(null)} aria-pressed={currentTitle() === null}>
                  <span className="wardrobe-title-none">NO TITLE</span><small>{currentTitle() === null ? 'SELECTED' : 'UNEQUIP'}</small>
                </button>
                {titleState.catalog.filter((item) => (titleFilter === 'all' || (titleFilter === 'owned' ? item.unlocked : !item.unlocked)) && (titleFamilyFilter === 'ALL' || item.family === titleFamilyFilter)).map((item) => (
                  <button key={item.title_id} type="button" className={`wardrobe-title-option${currentTitle()?.title_id === item.title_id ? ' is-selected' : ''}${item.equipped ? ' is-equipped' : ''}${!item.unlocked ? ' is-locked' : ''}`} disabled={!item.unlocked || item.enabled === false} onClick={() => setPreviewTitle(item)} aria-label={`${item.name}, ${item.unlocked ? 'UNLOCKED' : 'LOCKED'}`} aria-pressed={currentTitle()?.title_id === item.title_id}>
                    <TitleRenderer title={item} mode="standalone" />
                    <strong>{item.name}</strong><small>{item.equipped ? 'EQUIPPED' : item.unlocked ? 'UNLOCKED' : item.locked_reason ?? 'LOCKED'}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="wardrobe-sheet-actions">
              <button type="button" className="pixel-button secondary" disabled={busy} onClick={cancelTitleSheet}>CANCEL</button>
              <button type="button" className="pixel-button" disabled={busy} onClick={() => void confirmTitleSheet()}>{busy ? 'SAVING...' : 'CONFIRM SELECTION'}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
