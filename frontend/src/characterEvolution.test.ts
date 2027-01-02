import { describe, expect, it } from 'vitest';

import {
  CHARACTER_EVOLUTION_IDS,
  filterCharacterEvolutionRows,
} from './characterEvolution';
import type { AdminCharacterConfig } from './types';

const row = (id: string, min_level: number): AdminCharacterConfig => ({
  id,
  name: id,
  min_level,
  max_level: null,
  theme_color: '#43C6B4',
  visual_effect: null,
  sprite_asset: 'characters/v1/novice-adventurer.png',
  enabled: true,
  sort_order: min_level,
});

describe('Character Evolution V1 admin rows', () => {
  it('keeps only the four approved characters visible', () => {
    const rows = [
      row('novice-adventurer', 1),
      row('character-5', 1),
      row('adventure-runner', 10),
      row('character-6', 1),
      row('crimson-guardian', 25),
      row('orathian-champion', 50),
    ];

    expect(filterCharacterEvolutionRows(rows).map((item) => item.id)).toEqual([
      ...CHARACTER_EVOLUTION_IDS,
    ]);
  });
});
