import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api';
import type { AuraSelection, CharacterState } from './types';
import { CharacterRenderer, type CharacterAnimationState } from './ui/CharacterRenderer';
import { PixelButton, Status } from './ui/Pixel';

export function WardrobePage({
  initialCharacter,
  onCharacterChange,
}: {
  initialCharacter?: CharacterState;
  onCharacterChange: (character: CharacterState) => void;
}) {
  const [character, setCharacter] = useState<CharacterState | undefined>(initialCharacter);
  const [loading, setLoading] = useState(!initialCharacter);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [previewAnimation, setPreviewAnimation] = useState<CharacterAnimationState>('IDLE');
  const [previewAura, setPreviewAura] = useState<AuraSelection | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void api
      .wardrobe()
      .then((result) => {
        if (!active) return;
        setCharacter(result.data);
        setPreviewAura(result.data.equipped_aura);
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

  async function choose(
    mode: 'AUTO' | 'CUSTOM',
    characterId?: string,
    selectedAura: AuraSelection | null | undefined = undefined,
  ) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api.equipCharacter({
        mode,
        character_id: characterId,
        ...(mode === 'CUSTOM' ? { aura: selectedAura } : {}),
      });
      setCharacter(result.data);
      setPreviewAura(result.data.equipped_aura);
      onCharacterChange(result.data);
      setMessage(mode === 'AUTO' ? 'Auto Evolution equipped.' : 'Character equipped.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to equip character.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Status kind="loading">Loading wardrobe...</Status>;
  if (!character) return <Status kind="error">Unable to load your wardrobe.</Status>;

  const previewSecondaryAura = character.mode === 'AUTO' ? character.secondary_aura : null;
  const previewAuraId = previewAura ? `${previewAura.type}-${previewAura.color}` : 'none';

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

      <section className="wardrobe-preview ora-pixel-frame" aria-labelledby="wardrobe-preview-title">
        <div className="wardrobe-preview-character">
          <CharacterRenderer
            character={character.current}
            label={`${character.current.name} character preview`}
            animation={previewAnimation}
            aura={previewAura}
            secondaryAura={previewSecondaryAura}
          />
        </div>
        <div className="wardrobe-preview-copy">
          <p className="orathia-eyebrow">CURRENT LOOK</p>
          <h2 id="wardrobe-preview-title">{character.current.name}</h2>
          <p>LEVEL {character.level} · {character.mode === 'AUTO' ? 'AUTO EVOLUTION' : 'CUSTOM COSTUME'}</p>
          {character.current.fallback && <small>Current costume is unavailable. Showing your latest available evolution.</small>}
        </div>
        <div className="wardrobe-animation-selector" role="group" aria-label="Animation preview">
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

      <section className="wardrobe-auras ora-pixel-frame" aria-labelledby="wardrobe-aura-title">
        <div className="wardrobe-section-heading">
          <div>
            <p className="orathia-eyebrow">AURA COLLECTION</p>
            <h2 id="wardrobe-aura-title">ANIMATED AURAS</h2>
            <p>Choose an unlocked effect for CUSTOM mode. AUTO follows your evolution tier.</p>
          </div>
          <span className="wardrobe-counter">{character.aura_catalog.filter((item) => item.unlocked).length} / {character.aura_catalog.length}</span>
        </div>
        <div className="wardrobe-aura-grid">
          <article className={`wardrobe-aura-card ${previewAuraId === 'none' ? 'is-selected' : ''}`}>
            <div className="wardrobe-aura-card-art">
              <CharacterRenderer
                character={character.current}
                aura={null}
                secondaryAura={null}
                animate={false}
                label="No Aura preview"
              />
            </div>
            <div className="wardrobe-aura-card-copy">
              <h3>NO AURA</h3>
              <p>CUSTOM ONLY</p>
            </div>
            <PixelButton
              secondary={previewAuraId !== 'none'}
              disabled={busy || character.mode !== 'CUSTOM'}
              onClick={() => void choose('CUSTOM', character.current.id, null)}
            >
              {character.mode !== 'CUSTOM' ? 'CUSTOM ONLY' : previewAuraId === 'none' ? 'EQUIPPED' : 'EQUIP'}
            </PixelButton>
          </article>
          {character.aura_catalog.map((item) => {
            const selected = previewAuraId === item.id;
            return (
              <article className={`wardrobe-aura-card ${item.unlocked ? '' : 'is-locked'} ${selected ? 'is-selected' : ''}`} key={item.id}>
                <div className="wardrobe-aura-card-art">
                  <CharacterRenderer
                    character={character.current}
                    aura={{ type: item.type, color: item.color }}
                    secondaryAura={null}
                    animate={false}
                    label={`${item.label} aura preview`}
                  />
                </div>
                <div className="wardrobe-aura-card-copy">
                  <h3>{item.label}</h3>
                  <p>{item.unlocked ? 'UNLOCKED' : item.locked_reason ?? 'LOCKED'}</p>
                </div>
                {item.unlocked ? (
                  <PixelButton
                    secondary={!selected}
                    disabled={busy || character.mode !== 'CUSTOM'}
                    onClick={() => void choose('CUSTOM', character.current.id, { type: item.type, color: item.color })}
                  >
                    {character.mode !== 'CUSTOM' ? 'CUSTOM ONLY' : selected ? 'EQUIPPED' : 'EQUIP'}
                  </PixelButton>
                ) : (
                  <PixelButton secondary disabled aria-label={`${item.label} locked`}>
                    LOCKED
                  </PixelButton>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="wardrobe-mode ora-pixel-frame" aria-labelledby="wardrobe-mode-title">
        <div>
          <p className="orathia-eyebrow">EQUIP MODE</p>
          <h2 id="wardrobe-mode-title">HOW SHOULD YOU EVOLVE?</h2>
        </div>
        <div className="wardrobe-mode-actions" role="group" aria-label="Character equip mode">
          <PixelButton secondary={character.mode !== 'AUTO'} disabled={busy} onClick={() => void choose('AUTO')}>
            AUTO EVOLUTION
          </PixelButton>
          <PixelButton secondary={character.mode !== 'CUSTOM'} disabled={busy} onClick={() => void choose('CUSTOM', character.current.id)}>
            CUSTOM COSTUME
          </PixelButton>
        </div>
      </section>

      <section className="wardrobe-collection" aria-labelledby="wardrobe-collection-title">
        <div className="wardrobe-section-heading">
          <div>
            <p className="orathia-eyebrow">YOUR COLLECTION</p>
            <h2 id="wardrobe-collection-title">UNLOCKED CHARACTERS</h2>
          </div>
          <span className="wardrobe-counter">{character.unlocked_count} / {character.collection.length}</span>
        </div>
        <div className="wardrobe-grid">
          {character.collection.map((item) => {
            const locked = !item.unlocked || !item.enabled;
            return (
              <article className={`wardrobe-card ora-pixel-frame ${locked ? 'is-locked' : ''}`} key={item.id}>
                <div className="wardrobe-card-art">
                  <CharacterRenderer
                    character={item}
                    label={`${item.name} character`}
                    aura={item.default_aura}
                    secondaryAura={item.secondary_aura}
                    animate={false}
                  />
                </div>
                <div className="wardrobe-card-copy">
                  <h3>{item.name}</h3>
                  <p>LEVEL {item.min_level}{item.max_level ? `–${item.max_level}` : '+'}</p>
                </div>
                {locked ? (
                  <button type="button" className="pixel-button secondary" disabled aria-label={`${item.name} locked`}>
                    LOCKED
                  </button>
                ) : item.equipped ? (
                  <button type="button" className="pixel-button" disabled>
                    EQUIPPED
                  </button>
                ) : (
                  <button type="button" className="pixel-button secondary" disabled={busy} onClick={() => void choose('CUSTOM', item.id, character.equipped_aura)}>
                    EQUIP
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
