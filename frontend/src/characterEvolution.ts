import type { AdminCharacterConfig } from './types';

export const CHARACTER_EVOLUTION_IDS = [
  'novice-adventurer',
  'adventure-runner',
  'crimson-guardian',
  'orathian-champion',
] as const;

const CHARACTER_EVOLUTION_ID_SET = new Set<string>(CHARACTER_EVOLUTION_IDS);

export function filterCharacterEvolutionRows(
  rows: AdminCharacterConfig[],
): AdminCharacterConfig[] {
  return rows.filter((row) => CHARACTER_EVOLUTION_ID_SET.has(row.id));
}
