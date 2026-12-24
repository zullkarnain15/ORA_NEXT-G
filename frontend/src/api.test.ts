import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './api';

describe('API client', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('returns typed health data from a successful response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: { status: 'ok' },
            meta: { request_id: 'test' },
          }),
          { status: 200 },
        ),
      ),
    );
    await expect(api.health()).resolves.toMatchObject({
      data: { status: 'ok' },
    });
  });

  it('reads the server capability state for Strava Activity Import', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              enabled: false,
              status: 'DISABLED',
              reason_code: 'STRAVA_SYNC_NOT_CONFIGURED',
              message: 'Browser control is not configured.',
              method: 'VPS_BROWSER_SESSION',
            },
            meta: { request_id: 'test' },
          }),
          { status: 200 },
        ),
      ),
    );

    await expect(api.activityImportCapability()).resolves.toMatchObject({
      data: { enabled: false, status: 'DISABLED' },
    });
  });

  it('reads verified Run module feature flags from the backend', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              verified: true,
              features: {
                LIVE_RUN_ENABLED: true,
                ACTIVITY_IMPORT_ENABLED: false,
                ATTENDANCE_ENABLED: true,
                ACTIVITY_HISTORY_ENABLED: false,
                OCR_SUBMISSION_ENABLED: false,
              },
            },
            meta: { request_id: 'test' },
          }),
          { status: 200 },
        ),
      ),
    );

    await expect(api.runFeatures()).resolves.toMatchObject({
      data: {
        verified: true,
        features: {
          ACTIVITY_IMPORT_ENABLED: false,
          ACTIVITY_HISTORY_ENABLED: false,
        },
      },
    });
  });

  it('converts network failures into a user-safe API error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('socket details')),
    );
    await expect(api.health()).rejects.toThrow(
      'Backend is unavailable. Check that the API is running.',
    );
  });

  it('uses the server error message for non-success responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { message: 'Request validation failed.' },
          }),
          { status: 422 },
        ),
      ),
    );
    await expect(api.health()).rejects.toThrow('Request validation failed.');
  });

  it('turns an aborted request into an actionable timeout error', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              const abortError = new Error('Aborted');
              abortError.name = 'AbortError';
              reject(abortError);
            });
          }),
      ),
    );
    const pending = expect(api.health()).rejects.toThrow(
      'Request timed out. Try again; no data was changed.',
    );
    await vi.advanceTimersByTimeAsync(8000);
    await pending;
    vi.useRealTimers();
  });
});
