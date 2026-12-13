import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from './support/testApp.js';

const ok = async () => undefined;
const fail = async () => {
  throw new Error('connection refused');
};

function buildApp(database = ok, nlp = ok) {
  return buildTestApp({ database, nlp }).app;
}

describe('health endpoints', () => {
  it('returns liveness on /health', async () => {
    const response = await request(buildApp()).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', service: 'api' });
  });

  it('reports all dependencies up', async () => {
    const response = await request(buildApp()).get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.checks).toEqual({ database: { status: 'up' }, nlp: { status: 'up' } });
  });

  it('reports degraded when the NLP service is down', async () => {
    const response = await request(buildApp(ok, fail)).get('/api/v1/health');
    expect(response.status).toBe(503);
    expect(response.body.status).toBe('degraded');
    expect(response.body.checks.nlp).toEqual({ status: 'down', error: 'connection refused' });
  });

  it('returns 404 json for unknown routes', async () => {
    const response = await request(buildApp()).get('/nope');
    expect(response.status).toBe(404);
    expect(response.body.error.message).toContain('/nope');
  });
});
