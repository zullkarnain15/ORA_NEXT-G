import { render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import App from './App';

vi.mock('./api', () => ({
  api: {
    health: vi.fn().mockResolvedValue({
      data: { status: 'ok', service: 'ora-next-g', uptime_seconds: 1 },
      meta: { request_id: 'test' },
    }),
    readiness: vi.fn().mockResolvedValue({
      data: {
        status: 'limited',
        ready: false,
        scope: 'application-only',
        checks: { application: 'ready', database: 'not_configured' },
      },
      meta: { request_id: 'test' },
    }),
    version: vi.fn().mockResolvedValue({
      data: { name: 'ORA_NEXT-G', version: '0.1.0' },
      meta: { request_id: 'test' },
    }),
  },
}));

it('shows real connectivity state after requests resolve', async () => {
  window.history.replaceState({}, '', '/dev/status');
  render(<App />);
  await waitFor(() =>
    expect(
      screen.getByText(
        /Connected|Database schema pending|Database unavailable/,
      ),
    ).toBeInTheDocument(),
  );
  expect(screen.getByText('ORA_NEXT-G')).toBeInTheDocument();
  expect(screen.getByText('Retry connection')).toBeInTheDocument();
});
