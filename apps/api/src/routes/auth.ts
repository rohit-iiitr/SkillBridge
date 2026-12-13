import { Router, type CookieOptions, type Response } from 'express';
import { z } from 'zod';
import type { AuthService, Session } from '../services/authService.js';

export const REFRESH_COOKIE = 'sb_refresh';
const REFRESH_COOKIE_PATH = '/api/v1/auth';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

const registerSchema = z.object({
  email,
  password: z.string().min(8).max(72),
  name: z.string().trim().min(1).max(100),
});

const loginSchema = z.object({
  email,
  password: z.string().min(1).max(72),
});

export interface AuthRouterOptions {
  secureCookies: boolean;
}

export function authRouter(auth: AuthService, options: AuthRouterOptions): Router {
  const router = Router();

  const baseCookie: CookieOptions = {
    httpOnly: true,
    secure: options.secureCookies,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  };

  function sendSession(res: Response, session: Session, status: number): void {
    res.cookie(REFRESH_COOKIE, session.refreshToken, {
      ...baseCookie,
      expires: session.refreshExpiresAt,
    });
    res.status(status).json({ user: session.user, accessToken: session.accessToken });
  }

  function readRefreshCookie(cookies: unknown): string | null {
    const value = (cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
    return typeof value === 'string' && value.length > 0 ? value : null;
  }

  router.post('/register', async (req, res) => {
    const input = registerSchema.parse(req.body);
    sendSession(res, await auth.register(input), 201);
  });

  router.post('/login', async (req, res) => {
    const input = loginSchema.parse(req.body);
    sendSession(res, await auth.login(input), 200);
  });

  router.post('/refresh', async (req, res) => {
    const token = readRefreshCookie(req.cookies);
    if (!token) {
      res.status(401).json({ error: { message: 'No active session' } });
      return;
    }
    try {
      sendSession(res, await auth.refresh(token), 200);
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE, baseCookie);
      throw error;
    }
  });

  router.post('/logout', async (req, res) => {
    const token = readRefreshCookie(req.cookies);
    if (token) {
      await auth.logout(token);
    }
    res.clearCookie(REFRESH_COOKIE, baseCookie);
    res.status(204).end();
  });

  return router;
}
