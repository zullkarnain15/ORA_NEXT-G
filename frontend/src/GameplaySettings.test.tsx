import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import { api } from './api';
import { GameplaySettings } from './GameplaySettings';
import type { AdminGameplaySettings } from './types';

vi.mock('./api', () => ({
  api: {
    adminPreviewGameplayXp: vi.fn().mockResolvedValue({
      data: { xp_awarded: 50, raw_xp: '50', formula: 'distance × xp_per_km' },
    }),
    adminSaveGameplaySettings: vi.fn().mockResolvedValue({ data: {} }),
    adminPreviewGameplayRecalculation: vi.fn().mockResolvedValue({
      data: {
        status: 'PREVIEW',
        cutoff_date: '2027-01-01',
        preview_fingerprint: 'a'.repeat(64),
        activities_scanned: 4,
        activities_affected: 2,
        participants_affected: 1,
        gameplay_eligible_activities: { current: 4, after: 2 },
        history_only_activities: { current: 0, after: 2 },
        permanent_xp_delta: -100,
        gameplay_distance_delta_km: -10,
        season_xp_delta: -100,
        guild_contribution_delta_km: -10,
        level_changes: 1,
        level_up: 0,
        level_down: 1,
      },
    }),
    adminRecalculateGameplay: vi.fn().mockResolvedValue({
      data: { status: 'COMPLETED', activities_affected: 2 },
    }),
  },
}));

const settings: AdminGameplaySettings = {
  experience_rules: {
    xp_per_km: {
      value: '10', active: true, editable: true, unit: 'XP / KM', description: 'XP rate',
    },
    daily_base_xp_cap: {
      value: null, active: false, editable: false, unit: 'XP / HARI', description: 'Inactive',
    },
  },
  activity_requirements: {
    gameplay_cutoff_date: {
      value: '2027-01-01', active: true, editable: true, unit: 'ASIA/JAKARTA', description: 'Cutoff',
    },
    minimum_valid_run_distance_km: {
      value: '1', active: true, editable: true, unit: 'KM', description: 'Minimum',
    },
    minimum_distance_to_earn_xp: {
      value: null, active: false, editable: false, unit: 'KM', description: 'Inactive',
    },
    ocr_daily_submission_limit: {
      value: 2, active: true, editable: true, unit: 'SUBMISSION / HARI', description: 'OCR',
    },
  },
  adventurer_settings: {
    min_length: 3,
    max_length: 16,
    allow_spaces: true,
    allow_numbers: true,
    description: 'Nickname rules',
  },
  configuration_audit: [],
};

beforeEach(() => vi.clearAllMocks());

it('saves the cutoff separately from recalculation and requires confirmation', async () => {
  const user = userEvent.setup();
  const onSaved = vi.fn();
  render(<GameplaySettings settings={settings} canWrite onSaved={onSaved} />);

  const dateInput = screen.getByLabelText('Gameplay Cut-off Date');
  await user.clear(dateInput);
  await user.type(dateInput, '2027-02-01');
  await user.click(screen.getByRole('button', { name: 'SAVE CHANGES' }));

  await waitFor(() =>
    expect(api.adminSaveGameplaySettings).toHaveBeenCalledWith(
      expect.objectContaining({ gameplay_cutoff_date: '2027-02-01' }),
    ),
  );

  await user.click(screen.getByRole('button', { name: 'PREVIEW IMPACT' }));
  expect(await screen.findByText(/Activities: 2 affected/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'RECALCULATE GAMEPLAY' }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(api.adminRecalculateGameplay).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'CONFIRM RECALCULATE' }));
  await waitFor(() =>
    expect(api.adminRecalculateGameplay).toHaveBeenCalledWith(
      '2027-01-01',
      'a'.repeat(64),
    ),
  );
});
