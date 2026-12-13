import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp, TEST_SECRET } from './support/testApp.js';

async function signedInApp() {
  const { app, repositories } = buildTestApp();
  const response = await request(app)
    .post('/api/v1/auth/register')
    .send({ email: 'grace@example.com', password: 'compilers-rule', name: 'Grace Hopper' });
  return { app, repositories, token: response.body.accessToken as string };
}

describe('me', () => {
  it('requires a bearer token', async () => {
    const { app } = buildTestApp();
    const response = await request(app).get('/api/v1/me');
    expect(response.status).toBe(401);
  });

  it('rejects a token signed with another secret', async () => {
    const { app } = buildTestApp();
    const forged = jwt.sign({ role: 'admin' }, 'another-secret-that-is-long-enough-to-pass', {
      subject: 'someone',
      issuer: 'skillbridge-api',
      audience: 'skillbridge-web',
    });
    const response = await request(app).get('/api/v1/me').set('Authorization', `Bearer ${forged}`);
    expect(response.status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const { app } = buildTestApp();
    const expired = jwt.sign({ role: 'candidate' }, TEST_SECRET, {
      subject: 'someone',
      issuer: 'skillbridge-api',
      audience: 'skillbridge-web',
      expiresIn: -10,
    });
    const response = await request(app).get('/api/v1/me').set('Authorization', `Bearer ${expired}`);
    expect(response.status).toBe(401);
  });

  it('returns the user with an empty profile after registration', async () => {
    const { app, token } = await signedInApp();
    const response = await request(app).get('/api/v1/me').set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe('grace@example.com');
    expect(response.body.profile).toEqual({
      targetRoles: [],
      location: null,
      remotePref: 'any',
      hoursPerWeek: null,
      experienceYears: null,
    });
  });

  it('updates the profile with normalized values', async () => {
    const { app, token } = await signedInApp();
    const response = await request(app)
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        targetRoles: [' Backend Engineer ', 'Backend Engineer', 'Data Engineer'],
        location: '   ',
        remotePref: 'hybrid',
        hoursPerWeek: 10,
        experienceYears: 2.46,
      });
    expect(response.status).toBe(200);
    expect(response.body.profile).toEqual({
      targetRoles: ['Backend Engineer', 'Data Engineer'],
      location: null,
      remotePref: 'hybrid',
      hoursPerWeek: 10,
      experienceYears: 2.5,
    });

    const partial = await request(app)
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ location: 'Bengaluru' });
    expect(partial.body.profile.location).toBe('Bengaluru');
    expect(partial.body.profile.remotePref).toBe('hybrid');
  });

  it('rejects invalid and unknown profile fields', async () => {
    const { app, token } = await signedInApp();
    const invalid = await request(app)
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ hoursPerWeek: 0, remotePref: 'moon' });
    expect(invalid.status).toBe(400);
    const paths = invalid.body.error.issues.map((issue: { path: string }) => issue.path);
    expect(paths).toEqual(expect.arrayContaining(['hoursPerWeek', 'remotePref']));

    const unknown = await request(app)
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ role: 'admin' });
    expect(unknown.status).toBe(400);
  });
});
