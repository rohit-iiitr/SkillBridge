import type { RemotePreference, UserRole } from '@prisma/client';

export type { RemotePreference, UserRole };

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: UserRole;
  createdAt: Date;
}

export interface ProfileRecord {
  targetRoles: string[];
  location: string | null;
  remotePref: RemotePreference;
  hoursPerWeek: number | null;
  experienceYears: number | null;
}

export type ProfileUpdate = Partial<ProfileRecord>;

export interface NewUser {
  email: string;
  passwordHash: string;
  name: string;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface NewRefreshToken {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  createWithProfile(user: NewUser): Promise<UserRecord | null>;
  getProfile(userId: string): Promise<ProfileRecord>;
  updateProfile(userId: string, update: ProfileUpdate): Promise<ProfileRecord>;
}

export interface RefreshTokenRepository {
  create(token: NewRefreshToken): Promise<void>;
  findByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeIfActive(id: string): Promise<boolean>;
  revokeAllForUser(userId: string): Promise<void>;
}

export interface Repositories {
  users: UserRepository;
  refreshTokens: RefreshTokenRepository;
}

export const emptyProfile: ProfileRecord = {
  targetRoles: [],
  location: null,
  remotePref: 'any',
  hoursPerWeek: null,
  experienceYears: null,
};
