import type { RequestHandler, Response } from 'express';
import type { AccessTokenClaims } from '../lib/tokens.js';
import type { AuthService } from '../services/authService.js';
import { HttpError } from './errorHandler.js';

export function requireAuth(auth: AuthService): RequestHandler {
  return (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      next(new HttpError(401, 'Authentication required'));
      return;
    }
    const claims = auth.authenticate(token);
    if (!claims) {
      next(new HttpError(401, 'Invalid or expired access token'));
      return;
    }
    res.locals.auth = claims;
    next();
  };
}

export function getAuth(res: Response): AccessTokenClaims {
  const claims = res.locals.auth as AccessTokenClaims | undefined;
  if (!claims) {
    throw new HttpError(401, 'Authentication required');
  }
  return claims;
}
