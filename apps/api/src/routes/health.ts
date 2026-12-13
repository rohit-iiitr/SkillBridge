import { Router } from 'express';

export type DependencyCheck = () => Promise<unknown>;

export interface HealthDependencies {
  database: DependencyCheck;
  nlp: DependencyCheck;
}

type CheckResult = { status: 'up' } | { status: 'down'; error: string };

async function runCheck(check: DependencyCheck): Promise<CheckResult> {
  try {
    await check();
    return { status: 'up' };
  } catch (error) {
    return { status: 'down', error: error instanceof Error ? error.message : String(error) };
  }
}

export function healthRouter(dependencies: HealthDependencies): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const [database, nlp] = await Promise.all([
      runCheck(dependencies.database),
      runCheck(dependencies.nlp),
    ]);
    const healthy = database.status === 'up' && nlp.status === 'up';
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      service: 'api',
      checks: { database, nlp },
    });
  });

  return router;
}
