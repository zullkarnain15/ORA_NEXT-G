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
});
