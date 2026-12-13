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

export type UserRole = 'candidate' | 'recruiter' | 'admin';

export type RemotePreference = 'remote' | 'hybrid' | 'onsite' | 'any';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export interface Profile {
  targetRoles: string[];
  location: string | null;
  remotePref: RemotePreference;
  hoursPerWeek: number | null;
  experienceYears: number | null;
}

export type ProfileUpdate = Partial<Profile>;

export interface MeResponse {
  user: User;
  profile: Profile;
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly issues: ValidationIssue[];

  constructor(status: number, message: string, issues: ValidationIssue[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.issues = issues;
  }
}

interface AuthResponse {
  user: User;
  accessToken: string;
}

interface ErrorBody {
  error?: { message?: string; issues?: ValidationIssue[] };
}

type SessionListener = (user: User | null) => void;

let accessToken: string | null = null;
let refreshInFlight: Promise<User | null> | null = null;
const sessionListeners = new Set<SessionListener>();

function setSession(token: string | null, user: User | null) {
  accessToken = token;
  for (const listener of sessionListeners) {
    listener(user);
  }
}

export function clearSession() {
  setSession(null, null);
}

export function onSessionChange(listener: SessionListener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

interface RequestOptions {
  method?: string;
  body?: unknown;
}

function send(path: string, options: RequestOptions, token: string | null = null) {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    credentials: 'include',
  });
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ErrorBody | null;
  return new ApiError(
    response.status,
    body?.error?.message ?? `Request failed with status ${response.status}`,
    body?.error?.issues ?? [],
  );
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as T;
}

export function refreshSession(): Promise<User | null> {
  refreshInFlight ??= (async () => {
    try {
      const response = await send('/api/v1/auth/refresh', { method: 'POST' });
      if (!response.ok) {
        clearSession();
        return null;
      }
      const data = (await response.json()) as AuthResponse;
      setSession(data.accessToken, data.user);
      return data.user;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function authorized<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response = await send(path, options, accessToken);
  if (response.status === 401) {
    const user = await refreshSession();
    if (!user) {
      throw new ApiError(401, 'Session expired, please log in again');
    }
    response = await send(path, options, accessToken);
  }
  return readJson<T>(response);
}

async function startSession(path: string, body: unknown): Promise<User> {
  const data = await readJson<AuthResponse>(await send(path, { method: 'POST', body }));
  setSession(data.accessToken, data.user);
  return data.user;
}

export function login(input: { email: string; password: string }): Promise<User> {
  return startSession('/api/v1/auth/login', input);
}

export function register(input: { name: string; email: string; password: string }): Promise<User> {
  return startSession('/api/v1/auth/register', input);
}

export async function logout(): Promise<void> {
  try {
    await send('/api/v1/auth/logout', { method: 'POST' });
  } finally {
    clearSession();
  }
}

export function fetchMe(): Promise<MeResponse> {
  return authorized<MeResponse>('/api/v1/me');
}

export async function updateProfile(update: ProfileUpdate): Promise<Profile> {
  const data = await authorized<{ profile: Profile }>('/api/v1/me/profile', {
    method: 'PATCH',
    body: update,
  });
  return data.profile;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_URL}/api/v1/health`);
  if (!response.ok && response.status !== 503) {
    throw new Error(`API responded with ${response.status}`);
  }
  return (await response.json()) as HealthResponse;
}
