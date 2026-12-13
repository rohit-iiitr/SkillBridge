import { describe, expect, it } from 'vitest';
import { json, mockApi } from '../test/utils';
import { ApiError, fetchMe, login } from './api';

const user = {
  id: 'u1',
  email: 'asha@example.com',
  name: 'Asha',
  role: 'candidate',
  createdAt: '2026-12-13T00:00:00.000Z',
};

const profile = {
  targetRoles: [],
  location: null,
  remotePref: 'any',
  hoursPerWeek: null,
  experienceYears: null,
};

describe('api client', () => {
  it('sends the access token and retries once after refreshing', async () => {
    const seen: string[] = [];
    let refreshed = false;
    mockApi({
      'POST /api/v1/auth/login': () => json({ user, accessToken: 'old' }),
      'POST /api/v1/auth/refresh': () => {
        refreshed = true;
        return json({ user, accessToken: 'new' });
      },
      'GET /api/v1/me': ({ headers }) => {
        seen.push(headers.Authorization ?? '');
        return headers.Authorization === 'Bearer new'
          ? json({ user, profile })
          : json({ error: { message: 'Invalid access token' } }, 401);
      },
    });

    await login({ email: user.email, password: 'password123' });
    const me = await fetchMe();

    expect(refreshed).toBe(true);
    expect(seen).toEqual(['Bearer old', 'Bearer new']);
    expect(me.user.email).toBe(user.email);
  });

  it('shares one refresh between concurrent requests', async () => {
    let refreshCalls = 0;
    mockApi({
      'POST /api/v1/auth/refresh': async () => {
        refreshCalls += 1;
        return json({ user, accessToken: 'fresh' });
      },
      'GET /api/v1/me': ({ headers }) =>
        headers.Authorization === 'Bearer fresh'
          ? json({ user, profile })
          : json({ error: { message: 'Missing access token' } }, 401),
    });

    await Promise.all([fetchMe(), fetchMe(), fetchMe()]);

    expect(refreshCalls).toBe(1);
  });

  it('throws a 401 error when the session cannot be refreshed', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': () => json({ error: { message: 'No active session' } }, 401),
      'GET /api/v1/me': () => json({ error: { message: 'Missing access token' } }, 401),
    });

    const failure = await fetchMe().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).status).toBe(401);
  });
});
