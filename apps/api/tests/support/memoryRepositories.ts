import { randomUUID } from 'node:crypto';
import {
  emptyProfile,
  type ProfileRecord,
  type RefreshTokenRecord,
  type Repositories,
  type UserRecord,
} from '../../src/repositories/types.js';

interface StoredToken extends RefreshTokenRecord {
  tokenHash: string;
}

export interface MemoryRepositories extends Repositories {
  state: {
    users: Map<string, UserRecord>;
    profiles: Map<string, ProfileRecord>;
    tokens: Map<string, StoredToken>;
  };
}

export function createMemoryRepositories(): MemoryRepositories {
  const users = new Map<string, UserRecord>();
  const profiles = new Map<string, ProfileRecord>();
  const tokens = new Map<string, StoredToken>();

  return {
    state: { users, profiles, tokens },
    users: {
      async findByEmail(email) {
        return [...users.values()].find((user) => user.email === email) ?? null;
      },
      async findById(id) {
        return users.get(id) ?? null;
      },
      async createWithProfile(input) {
        if ([...users.values()].some((user) => user.email === input.email)) {
          return null;
        }
        const user: UserRecord = {
          id: randomUUID(),
          role: 'candidate',
          createdAt: new Date(),
          ...input,
        };
        users.set(user.id, user);
        profiles.set(user.id, { ...emptyProfile, targetRoles: [] });
        return user;
      },
      async getProfile(userId) {
        return profiles.get(userId) ?? { ...emptyProfile, targetRoles: [] };
      },
      async updateProfile(userId, update) {
        const current = profiles.get(userId) ?? { ...emptyProfile, targetRoles: [] };
        const next = { ...current, ...update };
        profiles.set(userId, next);
        return next;
      },
    },
    refreshTokens: {
      async create(input) {
        const id = randomUUID();
        tokens.set(id, { id, revokedAt: null, ...input });
      },
      async findByHash(tokenHash) {
        const token = [...tokens.values()].find((entry) => entry.tokenHash === tokenHash);
        return token
          ? {
              id: token.id,
              userId: token.userId,
              expiresAt: token.expiresAt,
              revokedAt: token.revokedAt,
            }
          : null;
      },
      async revokeIfActive(id) {
        const token = tokens.get(id);
        if (!token || token.revokedAt) {
          return false;
        }
        token.revokedAt = new Date();
        return true;
      },
      async revokeAllForUser(userId) {
        for (const token of tokens.values()) {
          if (token.userId === userId && !token.revokedAt) {
            token.revokedAt = new Date();
          }
        }
      },
    },
  };
}
