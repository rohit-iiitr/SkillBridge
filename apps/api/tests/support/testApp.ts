import { createApp } from '../../src/app.js';
import type { HealthDependencies } from '../../src/routes/health.js';
import { createMemoryRepositories } from './memoryRepositories.js';

export const TEST_SECRET = 'test-secret-that-is-at-least-32-characters-long';

const ok = async () => undefined;

export function buildTestApp(health: Partial<HealthDependencies> = {}) {
  const repositories = createMemoryRepositories();
  const app = createApp({
    corsOrigin: 'http://localhost:5173',
    health: { database: ok, nlp: ok, ...health },
    repositories,
    auth: {
      accessTokenSecret: TEST_SECRET,
      accessTokenTtlSeconds: 900,
      refreshTokenTtlDays: 7,
      bcryptRounds: 4,
      secureCookies: false,
    },
  });
  return { app, repositories };
}
