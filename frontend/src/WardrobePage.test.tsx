import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './api';
import type { CharacterState } from './types';
import { WardrobePage } from './WardrobePage';

vi.mock('./ui/CharacterRenderer', () => ({
  CharacterRenderer: ({
    aura,
    secondaryAura,
    headEffect,
    wings,
  }: {
    aura?: { type: string; color: string } | null;
    secondaryAura?: { type: string; color: string } | null;
    headEffect?: { type: string; color: string } | null;
    wings?: { type: string; color: string } | null;
  }) => (
    <div data-testid="character-preview">
      {aura ? `${aura.type}-${aura.color}` : 'none'}|
      {secondaryAura ? `${secondaryAura.type}-${secondaryAura.color}` : 'none'}|
      {headEffect ? `${headEffect.type}-${headEffect.color}` : 'none'}|
      {wings ? `${wings.type}-${wings.color}` : 'none'}
    </div>
  ),
}));

vi.mock('./api', () => ({
  api: {
    wardrobe: vi.fn(),
    equipCharacter: vi.fn(),
  },
}));

const wardrobeState: CharacterState = {
  version: 1,
  level: 12,
  mode: 'CUSTOM',
  current: {
    id: 'adventure-runner',
    name: 'Emerald Runner',
    min_level: 10,
    max_level: 24,
    theme_color: '#6F8F4E',
    visual_effect: null,
    sprite_asset: 'characters/v1/adventure-runner.png',
    enabled: true,
    sort_order: 1,
    fallback: false,
    aura: { type: 'power', color: 'green', aura_id: 'power-green' },
    secondary_aura: { type: 'sparkle', color: 'blue', aura_id: 'sparkle-blue' },
  },
  collection: [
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
      unlocked: true,
      equipped: true,
    },
  ],
  unlocked_count: 1,
  primary_aura: { type: 'power', color: 'green', aura_id: 'power-green' },
  equipped_aura: { type: 'power', color: 'green', aura_id: 'power-green' },
  secondary_aura: { type: 'sparkle', color: 'blue', aura_id: 'sparkle-blue' },
  equipped_storm_aura: null,
  wings: null,
  equipped_wings: null,
  primary_aura_catalog: [
    {
      id: 'power-green',
      type: 'power',
      color: 'green',
      label: 'Green Power',
      unlocked: true,
      equipped: true,
    },
    {
      id: 'flame-red',
      type: 'flame',
      color: 'red',
      label: 'Red Flame',
      unlocked: false,
      equipped: false,
      locked_reason: 'Unlocks at level 25',
    },
    {
      id: 'storm-verdant-tempest',
      type: 'storm',
      color: 'green',
      label: 'Emerald Tempest',
      aura_id: 'storm-verdant-tempest',
      unlocked: true,
      equipped: false,
      slot: 'PRIMARY_AURA',
    },
    {
      id: 'storm-inferno-tempest',
      type: 'storm',
      color: 'orange',
      label: 'Astral Tempest',
      aura_id: 'storm-inferno-tempest',
      unlocked: true,
      equipped: false,
      slot: 'PRIMARY_AURA',
    },
  ],
  aura_catalog: [],
  secondary_aura_catalog: [
    {
      id: 'sparkle-blue',
      type: 'sparkle',
      color: 'blue',
      label: 'Blue Sparkle',
      aura_id: 'sparkle-blue',
      unlocked: true,
      equipped: true,
      slot: 'SECONDARY_AURA',
    },
    {
      id: 'orbit-green',
      type: 'orbit',
      color: 'green',
      label: 'Green Orbit',
      aura_id: 'orbit-green',
      unlocked: true,
      equipped: false,
      slot: 'SECONDARY_AURA',
    },
  ],
  head_accessory_catalog: [
    {
      id: 'halo-blue',
      type: 'halo',
      color: 'blue',
      label: 'Blue Halo',
      unlocked: true,
      equipped: false,
      slot: 'HEAD_ACCESSORY',
    },
  ],
  wings_catalog: [
    {
      id: 'guardian_wings',
      aura_id: 'guardian_wings',
      type: 'wings',
      color: 'default',
      label: 'Guardian Wings',
      unlocked: true,
      equipped: false,
      slot: 'WINGS',
    },
  ],
};

const mockedApi = vi.mocked(api);

describe('Wardrobe compact aura selector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedApi.wardrobe.mockResolvedValue({
      data: wardrobeState,
      meta: { request_id: 'test' },
    });
    mockedApi.equipCharacter.mockResolvedValue({
      data: wardrobeState,
      meta: { request_id: 'test' },
    });
  });

  it('shows the active equip mode as a high-contrast selected button', async () => {
    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('CUSTOMIZE LOOK');

    expect(screen.getByRole('button', { name: 'CUSTOM COSTUME' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'CUSTOM COSTUME' })).toHaveClass(
      'wardrobe-mode-option',
      'is-selected',
    );
    expect(screen.getByRole('button', { name: 'AUTO EVOLUTION' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('keeps locked options disabled and restores the preview on cancel', async () => {
    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('CUSTOMIZE LOOK');

    fireEvent.click(screen.getAllByRole('button', { name: 'CHANGE' })[0]);
    expect(
      screen.getByRole('dialog', { name: 'CHANGE PRIMARY AURA' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Red Flame, LOCKED/i }),
    ).toBeDisabled();

    fireEvent.click(
      screen.getByRole('button', { name: /Green Power, EQUIPPED/i }),
    );
    expect(screen.getByTestId('character-preview')).toHaveTextContent(
      'power-green|sparkle-blue|none|none',
    );
    fireEvent.click(screen.getByRole('button', { name: 'CANCEL' }));

    expect(
      screen.queryByRole('dialog', { name: 'CHANGE PRIMARY AURA' }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('character-preview')).toHaveTextContent(
      'power-green|sparkle-blue|none|none',
    );
    expect(screen.getAllByText('BLUE SPARKLE')[0]).toBeInTheDocument();
    expect(mockedApi.equipCharacter).not.toHaveBeenCalled();
  });

  it('keeps lower-level evolutions unlocked after a higher evolution is reached', async () => {
    const lowerEvolution = {
      ...wardrobeState.collection[0],
      id: 'novice-adventurer',
      name: 'Novice Adventurer',
      min_level: 1,
      max_level: 9,
      unlocked: true,
      eligible: false,
      equipped: false,
      locked_reason: null,
    };
    mockedApi.wardrobe.mockResolvedValue({
      data: {
        ...wardrobeState,
        level: 10,
        collection: [lowerEvolution, wardrobeState.collection[0]],
        unlocked_count: 2,
      },
      meta: { request_id: 'test' },
    });

    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('CUSTOMIZE LOOK');

    expect(
      screen.getByRole('option', {
        name: /Novice Adventurer · unlocked from level 1 · UNLOCKED/i,
      }),
    ).not.toBeDisabled();
    expect(screen.getAllByText('Novice Adventurer').length).toBeGreaterThan(0);
  });

  it('sends both aura slots only after confirmation', async () => {
    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('CUSTOMIZE LOOK');

    fireEvent.click(screen.getAllByRole('button', { name: 'CHANGE' })[1]);
    fireEvent.click(
      screen.getByRole('button', { name: /Green Orbit, UNLOCKED/i }),
    );
    expect(mockedApi.equipCharacter).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'CONFIRM SELECTION' }));
    await waitFor(() =>
      expect(mockedApi.equipCharacter).toHaveBeenCalledTimes(1),
    );
    expect(mockedApi.equipCharacter).toHaveBeenCalledWith({
      mode: 'CUSTOM',
      character_id: 'adventure-runner',
      primary_aura_id: 'power-green',
      secondary_aura_id: 'orbit-green',
      head_accessory_id: null,
      wings_id: null,
    });
  });

  it('keeps the confirmation action available on the ALL filter', async () => {
    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('CUSTOMIZE LOOK');

    fireEvent.click(screen.getAllByRole('button', { name: 'CHANGE' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'ALL' }));

    expect(
      screen.getByRole('button', { name: 'CONFIRM SELECTION' }),
    ).toBeInTheDocument();
  });

  it('previews and persists a Storm Aura through its dedicated slot', async () => {
    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('CUSTOMIZE LOOK');

    fireEvent.click(screen.getAllByRole('button', { name: 'CHANGE' })[0]);
    expect(screen.getByRole('dialog', { name: 'CHANGE PRIMARY AURA' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Astral Tempest, UNLOCKED/i }));
    expect(screen.getByTestId('character-preview')).toHaveTextContent('storm-orange');
    fireEvent.click(screen.getByRole('button', { name: 'CONFIRM SELECTION' }));

    await waitFor(() => expect(mockedApi.equipCharacter).toHaveBeenCalledTimes(1));
    expect(mockedApi.equipCharacter).toHaveBeenCalledWith({
      mode: 'CUSTOM',
      character_id: 'adventure-runner',
      primary_aura_id: 'storm-inferno-tempest',
      secondary_aura_id: 'sparkle-blue',
      head_accessory_id: null,
      wings_id: null,
    });
  });

  it('previews and persists a selected wing set independently', async () => {
    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('CUSTOMIZE LOOK');

    fireEvent.click(screen.getAllByRole('button', { name: 'CHANGE' })[3]);
    expect(screen.getByRole('dialog', { name: 'CHANGE WINGS' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Guardian Wings, UNLOCKED/i }));
    expect(screen.getByTestId('character-preview')).toHaveTextContent('power-green|sparkle-blue|none|wings-default');
    fireEvent.click(screen.getByRole('button', { name: 'CONFIRM SELECTION' }));

    await waitFor(() => expect(mockedApi.equipCharacter).toHaveBeenCalledTimes(1));
    expect(mockedApi.equipCharacter).toHaveBeenCalledWith({
      mode: 'CUSTOM',
      character_id: 'adventure-runner',
      primary_aura_id: 'power-green',
      secondary_aura_id: 'sparkle-blue',
      head_accessory_id: null,
      wings_id: 'guardian_wings',
    });
  });
});
