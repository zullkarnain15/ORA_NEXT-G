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
    stormAura,
  }: {
    aura?: { type: string; color: string } | null;
    secondaryAura?: { type: string; color: string } | null;
    stormAura?: { type: string; color: string } | null;
  }) => (
    <div data-testid="character-preview">
      {aura ? `${aura.type}-${aura.color}` : 'none'}|
      {secondaryAura ? `${secondaryAura.type}-${secondaryAura.color}` : 'none'}|
      {stormAura ? `${stormAura.type}-${stormAura.color}` : 'none'}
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
    aura: { type: 'sparkle', color: 'blue' },
    secondary_aura: null,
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
  equipped_aura: { type: 'sparkle', color: 'blue' },
  secondary_aura: null,
  equipped_storm_aura: null,
  aura_catalog: [
    {
      id: 'sparkle-blue',
      type: 'sparkle',
      color: 'blue',
      label: 'Blue Sparkle',
      unlocked: true,
      equipped: true,
    },
    {
      id: 'power-green',
      type: 'power',
      color: 'green',
      label: 'Green Power',
      unlocked: true,
      equipped: false,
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
  ],
  storm_aura_catalog: [
    {
      id: 'storm-verdant-tempest',
      type: 'storm',
      color: 'green',
      label: 'Verdant Tempest',
      aura_id: 'storm-verdant-tempest',
      unlocked: true,
      equipped: false,
      slot: 'STORM_AURA',
    },
    {
      id: 'storm-inferno-tempest',
      type: 'storm',
      color: 'orange',
      label: 'Inferno Tempest',
      aura_id: 'storm-inferno-tempest',
      unlocked: true,
      equipped: false,
      slot: 'STORM_AURA',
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

  it('keeps locked options disabled and restores the preview on cancel', async () => {
    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('ANIMATED AURAS');

    fireEvent.click(screen.getAllByRole('button', { name: 'CHANGE' })[0]);
    expect(
      screen.getByRole('dialog', { name: 'CHANGE AURA' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Red Flame, LOCKED/i }),
    ).toBeDisabled();

    fireEvent.click(
      screen.getByRole('button', { name: /Green Power, UNLOCKED/i }),
    );
    expect(screen.getByTestId('character-preview')).toHaveTextContent(
      'power-green|none',
    );
    fireEvent.click(screen.getByRole('button', { name: 'CANCEL' }));

    expect(
      screen.queryByRole('dialog', { name: 'CHANGE AURA' }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('character-preview')).toHaveTextContent(
      'sparkle-blue|none',
    );
    expect(screen.getAllByText('BLUE SPARKLE')[0]).toBeInTheDocument();
    expect(mockedApi.equipCharacter).not.toHaveBeenCalled();
  });

  it('sends both aura slots only after confirmation', async () => {
    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('ANIMATED AURAS');

    fireEvent.click(screen.getAllByRole('button', { name: 'CHANGE' })[1]);
    fireEvent.click(
      screen.getByRole('button', { name: /Green Power, UNLOCKED/i }),
    );
    expect(mockedApi.equipCharacter).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'CONFIRM SELECTION' }));
    await waitFor(() =>
      expect(mockedApi.equipCharacter).toHaveBeenCalledTimes(1),
    );
    expect(mockedApi.equipCharacter).toHaveBeenCalledWith({
      mode: 'CUSTOM',
      character_id: 'adventure-runner',
      aura: { type: 'sparkle', color: 'blue' },
      secondary_aura: { type: 'power', color: 'green' },
    });
  });

  it('keeps the confirmation action available on the ALL filter', async () => {
    render(
      <MemoryRouter>
        <WardrobePage onCharacterChange={vi.fn()} />
      </MemoryRouter>,
    );
    await screen.findByText('ANIMATED AURAS');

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
    await screen.findByText('ANIMATED AURAS');

    fireEvent.click(screen.getAllByRole('button', { name: 'CHANGE' })[2]);
    expect(screen.getByRole('dialog', { name: 'CHANGE STORM AURA' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Inferno Tempest, UNLOCKED/i }));
    expect(screen.getByTestId('character-preview')).toHaveTextContent('storm-orange');
    fireEvent.click(screen.getByRole('button', { name: 'CONFIRM SELECTION' }));

    await waitFor(() => expect(mockedApi.equipCharacter).toHaveBeenCalledTimes(1));
    expect(mockedApi.equipCharacter).toHaveBeenCalledWith({
      mode: 'CUSTOM',
      character_id: 'adventure-runner',
      aura: { type: 'sparkle', color: 'blue' },
      secondary_aura: null,
      storm_aura_id: 'storm-inferno-tempest',
    });
  });
});
