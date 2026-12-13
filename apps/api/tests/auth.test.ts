import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from './support/testApp.js';

const credentials = { email: 'Ada@Example.com', password: 'correct-horse', name: 'Ada Lovelace' };

function refreshCookie(response: request.Response): string {
  const header = response.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = header?.find((value) => value.startsWith('sb_refresh='));
  if (!cookie) {
    throw new Error('refresh cookie missing');
  }
  return cookie.split(';')[0] ?? '';
}

async function register(app: ReturnType<typeof buildTestApp>['app']) {
  return request(app).post('/api/v1/auth/register').send(credentials);
}

describe('auth', () => {
  it('registers a user, normalizes the email and sets an httpOnly refresh cookie', async () => {
    const { app } = buildTestApp();
    const response = await register(app);
    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({
      email: 'ada@example.com',
      name: 'Ada Lovelace',
      role: 'candidate',
    });
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(typeof response.body.accessToken).toBe('string');
    const header = (response.headers['set-cookie'] as unknown as string[]).join(';');
    expect(header).toContain('HttpOnly');
    expect(header).toContain('Path=/api/v1/auth');
    expect(header).toContain('SameSite=Strict');
  });

  it('rejects a duplicate email with 409', async () => {
    const { app } = buildTestApp();
    await register(app);
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...credentials, email: 'ada@example.com' });
    expect(response.status).toBe(409);
  });

  it('validates registration input', async () => {
    const { app } = buildTestApp();
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'not-an-email', password: 'short', name: '' });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Validation failed');
    const paths = response.body.error.issues.map((issue: { path: string }) => issue.path);
    expect(paths).toEqual(expect.arrayContaining(['email', 'password', 'name']));
  });

  it('rejects malformed json with 400', async () => {
    const { app } = buildTestApp();
    const response = await request(app)
      .post('/api/v1/auth/login')
      .set('content-type', 'application/json')
      .send('{"email":');
    expect(response.status).toBe(400);
  });

  it('logs in with valid credentials', async () => {
    const { app } = buildTestApp();
    await register(app);
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: credentials.password });
    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe('ada@example.com');
    expect(refreshCookie(response)).toMatch(/^sb_refresh=.+/);
  });

  it('rejects a wrong password and an unknown email with the same 401', async () => {
    const { app } = buildTestApp();
    await register(app);
    const wrong = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: 'wrong-password' });
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever-123' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('rotates the refresh token on refresh', async () => {
    const { app } = buildTestApp();
    const first = refreshCookie(await register(app));
    const response = await request(app).post('/api/v1/auth/refresh').set('Cookie', first);
    expect(response.status).toBe(200);
    expect(typeof response.body.accessToken).toBe('string');
    const second = refreshCookie(response);
    expect(second).not.toBe(first);
  });

  it('revokes every session when a rotated token is reused', async () => {
    const { app } = buildTestApp();
    const first = refreshCookie(await register(app));
    const rotated = await request(app).post('/api/v1/auth/refresh').set('Cookie', first);
    const second = refreshCookie(rotated);

    const reuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', first);
    expect(reuse.status).toBe(401);

    const afterReuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', second);
    expect(afterReuse.status).toBe(401);
  });

  it('returns 401 on refresh without a cookie', async () => {
    const { app } = buildTestApp();
    const response = await request(app).post('/api/v1/auth/refresh');
    expect(response.status).toBe(401);
  });

  it('logs out and invalidates the refresh token', async () => {
    const { app } = buildTestApp();
    const cookie = refreshCookie(await register(app));
    const logout = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie);
    expect(logout.status).toBe(204);
    const cleared = (logout.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cleared).toContain('sb_refresh=;');
    const refresh = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(refresh.status).toBe(401);
  });
});
