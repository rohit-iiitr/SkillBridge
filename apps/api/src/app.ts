import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import type { Repositories } from './repositories/types.js';
import { authRouter } from './routes/auth.js';
import { healthRouter, type HealthDependencies } from './routes/health.js';
import { meRouter } from './routes/me.js';
import { createAuthService, type AuthConfig } from './services/authService.js';

export interface AppOptions {
  corsOrigin: string;
  health: HealthDependencies;
  repositories: Repositories;
  auth: AuthConfig & { secureCookies: boolean };
}

export function createApp(options: AppOptions): Express {
  const app = express();
  const auth = createAuthService(options.repositories, options.auth);

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: options.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'api' });
  });

  const v1 = express.Router();
  v1.use('/health', healthRouter(options.health));
  v1.use('/auth', authRouter(auth, { secureCookies: options.auth.secureCookies }));
  v1.use('/me', meRouter(auth, options.repositories));
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
