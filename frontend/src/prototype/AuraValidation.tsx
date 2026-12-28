import { CharacterRenderer } from '../ui/CharacterRenderer';
import { AURA_COLORS, AURA_TYPES, type AuraColor, type CosmeticColor, type CosmeticType, type CharacterEvolutionData } from '../types';
import '../styles/character-system.css';

const characters: CharacterEvolutionData[] = [
  {
    id: 'novice-adventurer',
    name: 'Novice Adventurer',
    min_level: 1,
    max_level: 9,
    theme_color: '#4D9DE0',
    visual_effect: null,
    sprite_asset: 'characters/v1/novice-adventurer.png',
    enabled: true,
    sort_order: 0,
    default_aura: { type: 'sparkle', color: 'blue' },
  },
  {
    id: 'adventure-runner',
    name: 'Emerald Runner',
    min_level: 10,
    max_level: 24,
    theme_color: '#6F8F4E',
    visual_effect: null,
    sprite_asset: 'characters/v1/adventure-runner.png',
    enabled: true,
    sort_order: 1,
    default_aura: { type: 'power', color: 'green' },
  },
  {
    id: 'crimson-guardian',
    name: 'Crimson Guardian',
    min_level: 25,
    max_level: 49,
    theme_color: '#FF8379',
    visual_effect: null,
    sprite_asset: 'characters/v1/crimson-guardian.png',
    enabled: true,
    sort_order: 2,
    default_aura: { type: 'flame', color: 'red' },
  },
  {
    id: 'orathian-champion',
    name: 'Orathian Champion',
    min_level: 50,
    max_level: null,
    theme_color: '#F6C65B',
    visual_effect: null,
    sprite_asset: 'characters/v1/orathian-champion.png',
    enabled: true,
    sort_order: 3,
    default_aura: { type: 'flame', color: 'gold' },
    secondary_aura: { type: 'sparkle', color: 'gold' },
  },
];

const circleShieldNames: Record<AuraColor, string> = {
  blue: 'TIDAL AEGIS',
  green: 'VERDANT AEGIS',
  red: 'INFERNO AEGIS',
  gold: 'DIVINE AEGIS',
};

const auraName = (type: CosmeticType, color: CosmeticColor) =>
  type === 'shield' ? circleShieldNames[color as AuraColor] : `${color} ${type}`.toUpperCase();

export function AuraValidation() {
  const champion = characters[3];
  return (
    <main className="aura-validation">
      <header className="aura-validation-heading">
        <div>
          <p className="orathia-eyebrow">LOCAL VISUAL VALIDATION</p>
          <h1>AURA SYSTEM V2</h1>
          <p>Four evolution defaults and all 20 aura variants. Synthetic data only.</p>
        </div>
        <span className="wardrobe-counter">20 VARIANTS</span>
      </header>
      <section className="aura-validation-defaults" aria-labelledby="aura-defaults-title">
        <div className="aura-validation-section-heading">
          <p className="orathia-eyebrow">EVOLUTION DEFAULTS</p>
          <h2 id="aura-defaults-title">AUTO AURAS</h2>
        </div>
        <div className="aura-validation-default-grid">
          {characters.map((character) => (
            <article className="aura-validation-card" key={character.id}>
              <div className="aura-validation-character">
                <CharacterRenderer
                  character={character}
                  aura={character.default_aura}
                  secondaryAura={character.secondary_aura}
                  autoSequence
                  label={`${character.name} default aura`}
                />
              </div>
              <h3>{character.name}</h3>
              <p>{character.default_aura ? auraName(character.default_aura.type, character.default_aura.color) : 'NO AURA'}</p>
              {character.secondary_aura && <small>+ {auraName(character.secondary_aura.type, character.secondary_aura.color)}</small>}
            </article>
          ))}
        </div>
      </section>
      <section className="aura-validation-variants" aria-labelledby="aura-variants-title">
        <div className="aura-validation-section-heading">
          <p className="orathia-eyebrow">WARDROBE AURA CATEGORY</p>
          <h2 id="aura-variants-title">ALL AURA VARIANTS</h2>
        </div>
        <div className="aura-validation-variant-grid">
          {AURA_TYPES.flatMap((type) => AURA_COLORS.map((color) => ({ type, color }))).map((aura) => (
            <article className="aura-validation-variant" key={`${aura.type}-${aura.color}`}>
              <div className="aura-validation-variant-art">
                <CharacterRenderer
                  character={champion}
                  aura={aura}
                  secondaryAura={null}
                  animate={aura.type === 'shield'}
                  label={`${auraName(aura.type, aura.color)} preview`}
                />
              </div>
              <strong>{auraName(aura.type, aura.color)}</strong>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
