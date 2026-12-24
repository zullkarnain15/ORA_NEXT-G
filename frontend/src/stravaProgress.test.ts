import { describe, expect, it } from 'vitest';

import {
  isTerminalStravaJob,
  stravaJobStatusLabel,
  stravaResultCounters,
  stravaStageLabel,
} from './stravaProgress';

describe('Strava progress state', () => {
  it('maps observed service phases without inventing a percentage', () => {
    expect(stravaStageLabel('LOADING_FEED', 'RUNNING')).toBe(
      'Loading club feed',
    );
    expect(stravaStageLabel('SAVING_LOCAL', 'RUNNING')).toBe(
      'Processing and deduplication',
    );
    expect(stravaStageLabel('SYNCING_ORA', 'RUNNING')).toBe(
      'Delivering to ORA',
    );
  });

  it('distinguishes terminal and authentication states', () => {
    expect(isTerminalStravaJob('COMPLETED')).toBe(true);
    expect(isTerminalStravaJob('RUNNING')).toBe(false);
    expect(stravaJobStatusLabel('LOGIN_REQUIRED')).toBe('LOGIN REQUIRED');
    expect(stravaJobStatusLabel('RUNNING', 'RECOVERING')).toBe(
      'RECOVERING SESSION',
    );
  });

  it('uses returned result counters and ORA outcomes', () => {
    expect(
      stravaResultCounters({
        summary: {
          feed_items_found: 4,
          unique_activities: 3,
          new_records_saved: 2,
          duplicates_skipped: 1,
          execution_duration_seconds: 2.5,
        },
        ora: {
          received: 3,
          statuses: [
            { status: 'NEW' },
            { status: 'UNMAPPED' },
            { status: 'DUPLICATE' },
          ],
        },
      }),
    ).toMatchObject({
      discovered: 4,
      unique: 3,
      newActivities: 2,
      duplicates: 1,
      delivered: 1,
      oraDuplicates: 1,
      pendingMapping: 1,
      durationSeconds: 2.5,
    });
  });
});
