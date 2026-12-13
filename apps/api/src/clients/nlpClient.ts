export interface NlpHealth {
  status: string;
  service: string;
  version: string;
}

export interface NlpClient {
  health(): Promise<NlpHealth>;
}

export class NlpServiceError extends Error {
  constructor(
    message: string,
    readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'NlpServiceError';
  }
}

export function createNlpClient(
  baseUrl: string,
  serviceToken: string,
  timeoutMs = 5000,
): NlpClient {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let response: Response;
    try {
      response = await fetch(new URL(path, baseUrl), {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          'X-Service-Token': serviceToken,
          ...init.headers,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new NlpServiceError(`NLP service unreachable: ${reason}`);
    }
    if (!response.ok) {
      throw new NlpServiceError(`NLP service responded with ${response.status}`, response.status);
    }
    return (await response.json()) as T;
  }

  return {
    health: () => request<NlpHealth>('/health'),
  };
}
