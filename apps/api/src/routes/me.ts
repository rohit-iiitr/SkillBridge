import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../middleware/errorHandler.js';
import { getAuth, requireAuth } from '../middleware/requireAuth.js';
import type { Repositories } from '../repositories/types.js';
import { toPublicUser, type AuthService } from '../services/authService.js';

const profileUpdateSchema = z
  .object({
    targetRoles: z
      .array(z.string().trim().min(1).max(80))
      .max(10)
      .transform((roles) => [...new Set(roles)]),
    location: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .transform((value) => (value ? value : null)),
    remotePref: z.enum(['remote', 'hybrid', 'onsite', 'any']),
    hoursPerWeek: z.number().int().min(1).max(80).nullable(),
    experienceYears: z
      .number()
      .min(0)
      .max(60)
      .nullable()
      .transform((value) => (value === null ? null : Math.round(value * 10) / 10)),
  })
  .partial()
  .strict();

export function meRouter(auth: AuthService, repositories: Repositories): Router {
  const router = Router();
  router.use(requireAuth(auth));

  router.get('/', async (_req, res) => {
    const { userId } = getAuth(res);
    const user = await repositories.users.findById(userId);
    if (!user) {
      throw new HttpError(401, 'Account no longer exists');
    }
    const profile = await repositories.users.getProfile(userId);
    res.json({ user: toPublicUser(user), profile });
  });

  router.patch('/profile', async (req, res) => {
    const { userId } = getAuth(res);
    const update = profileUpdateSchema.parse(req.body ?? {});
    const profile = await repositories.users.updateProfile(userId, update);
    res.json({ profile });
  });

  return router;
}
