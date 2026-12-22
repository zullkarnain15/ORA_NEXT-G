import type {
  ApiResponse,
  HealthData,
  ReadinessData,
  VersionData,
} from './types';
import { ApiError } from './types';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function get<T>(path: string): Promise<ApiResponse<T>> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new ApiError(
      'Backend is unavailable. Check that the API is running.',
      0,
    );
  }

  const body = (await response.json().catch(() => null)) as
    | ApiResponse<T>
    | { error?: { message?: string } }
    | null;
  if (!response.ok) {
    throw new ApiError(
      body && 'error' in body && body.error?.message
        ? body.error.message
        : 'Request failed.',
      response.status,
    );
  }
  return body as ApiResponse<T>;
}

export const api = {
  health: () => get<HealthData>('/health'),
  readiness: () => get<ReadinessData>('/ready'),
  version: () => get<VersionData>('/version'),
};
