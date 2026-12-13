export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export type CheckStatus = { status: 'up' } | { status: 'down'; error: string };

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  checks: {
    database: CheckStatus;
    nlp: CheckStatus;
  };
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_URL}/api/v1/health`);
  if (!response.ok && response.status !== 503) {
    throw new Error(`API responded with ${response.status}`);
  }
  return (await response.json()) as HealthResponse;
}
