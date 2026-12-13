import bcrypt from 'bcryptjs';
import {
  generateRefreshToken,
  hashToken,
  signAccessToken,
  verifyAccessToken,
  type AccessTokenClaims,
} from '../lib/tokens.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { Repositories, UserRecord, UserRole } from '../repositories/types.js';

export interface AuthConfig {
  accessTokenSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  bcryptRounds: number;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: Date;
}

export interface Session {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface AuthService {
  register(input: { email: string; password: string; name: string }): Promise<Session>;
  login(input: { email: string; password: string }): Promise<Session>;
  refresh(refreshToken: string): Promise<Session>;
  logout(refreshToken: string): Promise<void>;
  authenticate(accessToken: string): AccessTokenClaims | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function createAuthService(repositories: Repositories, config: AuthConfig): AuthService {
  const { users, refreshTokens } = repositories;
  let decoyHash: Promise<string> | undefined;

  const invalidCredentials = () => new HttpError(401, 'Invalid email or password');
  const invalidSession = () => new HttpError(401, 'Session expired, please log in again');

  async function startSession(user: UserRecord): Promise<Session> {
    const refreshToken = generateRefreshToken();
    const refreshExpiresAt = new Date(Date.now() + config.refreshTokenTtlDays * DAY_MS);
    await refreshTokens.create({
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: refreshExpiresAt,
    });
    const accessToken = signAccessToken(
      { userId: user.id, role: user.role },
      config.accessTokenSecret,
      config.accessTokenTtlSeconds,
    );
    return { user: toPublicUser(user), accessToken, refreshToken, refreshExpiresAt };
  }

  return {
    async register({ email, password, name }) {
      const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
      const user = await users.createWithProfile({ email, passwordHash, name });
      if (!user) {
        throw new HttpError(409, 'An account with this email already exists');
      }
      return startSession(user);
    },

    async login({ email, password }) {
      const user = await users.findByEmail(email);
      if (!user) {
        decoyHash ??= bcrypt.hash('decoy-password', config.bcryptRounds);
        await bcrypt.compare(password, await decoyHash);
        throw invalidCredentials();
      }
      const matches = await bcrypt.compare(password, user.passwordHash);
      if (!matches) {
        throw invalidCredentials();
      }
      return startSession(user);
    },

    async refresh(refreshToken) {
      const record = await refreshTokens.findByHash(hashToken(refreshToken));
      if (!record) {
        throw invalidSession();
      }
      if (record.revokedAt) {
        await refreshTokens.revokeAllForUser(record.userId);
        throw invalidSession();
      }
      if (record.expiresAt.getTime() <= Date.now()) {
        throw invalidSession();
      }
      const rotated = await refreshTokens.revokeIfActive(record.id);
      if (!rotated) {
        await refreshTokens.revokeAllForUser(record.userId);
        throw invalidSession();
      }
      const user = await users.findById(record.userId);
      if (!user) {
        throw invalidSession();
      }
      return startSession(user);
    },

    async logout(refreshToken) {
      const record = await refreshTokens.findByHash(hashToken(refreshToken));
      if (record) {
        await refreshTokens.revokeIfActive(record.id);
      }
    },

    authenticate(accessToken) {
      return verifyAccessToken(accessToken, config.accessTokenSecret);
    },
  };
}
