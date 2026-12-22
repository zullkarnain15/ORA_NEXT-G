export interface ApiMeta {
  request_id: string;
}

export interface ApiResponse<T> {
  data: T;
  meta: ApiMeta;
}

export interface HealthData {
  status: string;
  service: string;
  uptime_seconds: number;
}

export interface ReadinessData {
  status: string;
  ready: boolean;
  scope: string;
  checks: { application: string; database: string; schema?: string };
}

export interface VersionData {
  name: string;
  version: string;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}
