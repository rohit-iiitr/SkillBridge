import { Prisma, type PrismaClient, type Profile } from '@prisma/client';
import {
  emptyProfile,
  type ProfileRecord,
  type ProfileUpdate,
  type Repositories,
  type UserRecord,
} from './types.js';

const userSelect = {
  id: true,
  email: true,
  passwordHash: true,
  name: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

function toProfileRecord(profile: Profile): ProfileRecord {
  return {
    targetRoles: profile.targetRoles,
    location: profile.location,
    remotePref: profile.remotePref,
    hoursPerWeek: profile.hoursPerWeek,
    experienceYears: profile.experienceYears === null ? null : profile.experienceYears.toNumber(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export function createPrismaRepositories(prisma: PrismaClient): Repositories {
  return {
    users: {
      findByEmail: (email) => prisma.user.findUnique({ where: { email }, select: userSelect }),

      findById: (id) => prisma.user.findUnique({ where: { id }, select: userSelect }),

      async createWithProfile(user): Promise<UserRecord | null> {
        try {
          return await prisma.user.create({
            data: { ...user, profile: { create: {} } },
            select: userSelect,
          });
        } catch (error) {
          if (isUniqueViolation(error)) {
            return null;
          }
          throw error;
        }
      },

      async getProfile(userId) {
        const profile = await prisma.profile.findUnique({ where: { userId } });
        return profile ? toProfileRecord(profile) : { ...emptyProfile };
      },

      async updateProfile(userId, update: ProfileUpdate) {
        const profile = await prisma.profile.upsert({
          where: { userId },
          create: { userId, ...update },
          update,
        });
        return toProfileRecord(profile);
      },
    },

    refreshTokens: {
      async create(token) {
        await prisma.refreshToken.create({ data: token });
      },

      findByHash: (tokenHash) =>
        prisma.refreshToken.findUnique({
          where: { tokenHash },
          select: { id: true, userId: true, expiresAt: true, revokedAt: true },
        }),

      async revokeIfActive(id) {
        const result = await prisma.refreshToken.updateMany({
          where: { id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        return result.count === 1;
      },

      async revokeAllForUser(userId) {
        await prisma.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      },
    },
  };
}
