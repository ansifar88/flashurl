import { randomUUID } from "node:crypto";
import { AppError, ErrorCode } from "@flashurl/errors";

import { env } from "../../../config/env";
import { sequelize } from "../../../infrastructure/database/connection";
import {
  generateOpaqueToken,
  hashToken,
  safeHashEqual,
} from "../../../utils/crypto";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../../../utils/mailer";
import {
  findUserByEmail,
  findUserById,
  incrementUserTokenVersion,
  markUserEmailVerified,
  updateUserPasswordRecord,
} from "../../users/repositories/user.repository";
import type { UserRole } from "../../users/models/user.model";
import {
  createRefreshSession,
  findRefreshSessionById,
  listActiveUserSessions,
  markSessionRotated,
  revokeAllUserSessions,
  revokeSessionById,
  revokeSessionFamily,
} from "../repositories/session.repository";
import {
  createUserToken,
  findValidUserTokenByHash,
  invalidateUnusedTokensForUser,
  markUserTokenUsed,
} from "../repositories/user-token.repository";
import { hashPassword, verifyPassword } from "../utils/password";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../utils/token";

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

export interface RequestMetadata {
  userAgent: string | null;
  ipAddress: string | null;
}

interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResult {
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
  };
  accessToken: string;
  refreshToken: string;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
}

export interface SessionSummary {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  lastUsedAt: Date;
  createdAt: Date;
  expiresAt: Date;
  isCurrent: boolean;
}

export async function issueSessionTokens(
  userId: string,
  tokenVersion: number,
  familyId: string,
  metadata: RequestMetadata,
  transaction?: Parameters<typeof createRefreshSession>[1],
): Promise<{ sessionId: string; accessToken: string; refreshToken: string }> {
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TOKEN_TTL * 1000);

  const [accessToken, refreshToken] = await Promise.all([
    generateAccessToken(userId, tokenVersion),
    generateRefreshToken(userId, sessionId, familyId),
  ]);

  await createRefreshSession(
    {
      id: sessionId,
      userId,
      familyId,
      tokenHash: hashToken(refreshToken),
      userAgent: metadata.userAgent,
      ipAddress: metadata.ipAddress,
      expiresAt,
    },
    transaction,
  );

  return { sessionId, accessToken, refreshToken };
}

export async function loginUser(
  input: LoginInput,
  metadata: RequestMetadata = { userAgent: null, ipAddress: null },
): Promise<LoginResult> {
  const email = input.email.trim().toLowerCase();
  const user = await findUserByEmail(email);

  if (!user || !user.isActive) {
    throw new AppError(ErrorCode.INVALID_CREDENTIALS);
  }

  const isPasswordValid = await verifyPassword(
    user.passwordHash,
    input.password,
  );
  if (!isPasswordValid) {
    throw new AppError(ErrorCode.INVALID_CREDENTIALS);
  }

  const familyId = randomUUID();
  const { accessToken, refreshToken } = await issueSessionTokens(
    user.id,
    user.tokenVersion,
    familyId,
    metadata,
  );

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    accessToken,
    refreshToken,
  };
}

type TransactionRefreshOutcome =
  | { ok: true; tokens: RefreshResult }
  | { ok: false; action: { type: "family"; familyId: string } | { type: "session"; sessionId: string } };

export async function refreshUserSession(
  token: string,
  metadata: RequestMetadata = { userAgent: null, ipAddress: null },
): Promise<RefreshResult> {
  let verified;
  try {
    verified = await verifyRefreshToken(token);
  } catch {
    throw new AppError(ErrorCode.UNAUTHORIZED);
  }

  const outcome: TransactionRefreshOutcome = await sequelize.transaction(
    async (transaction): Promise<TransactionRefreshOutcome> => {
      const existingSession = await findRefreshSessionById(
        verified.sessionId,
        transaction,
      );

      if (!existingSession || existingSession.userId !== verified.userId) {
        throw new AppError(ErrorCode.UNAUTHORIZED);
      }

      // Reuse detection: return action to execute once row lock is released.
      if (existingSession.revokedAt !== null) {
        return {
          ok: false,
          action: { type: "family", familyId: existingSession.familyId },
        };
      }

      if (existingSession.expiresAt.getTime() <= Date.now()) {
        return {
          ok: false,
          action: { type: "session", sessionId: existingSession.id },
        };
      }

      if (!safeHashEqual(hashToken(token), existingSession.tokenHash)) {
        return {
          ok: false,
          action: { type: "family", familyId: existingSession.familyId },
        };
      }

      const user = await findUserById(verified.userId, transaction);
      if (!user || !user.isActive) {
        return {
          ok: false,
          action: { type: "family", familyId: existingSession.familyId },
        };
      }

      const { sessionId, accessToken, refreshToken } = await issueSessionTokens(
        user.id,
        user.tokenVersion,
        existingSession.familyId,
        metadata,
        transaction,
      );

      await markSessionRotated(existingSession.id, sessionId, transaction);

      return {
        ok: true,
        tokens: { accessToken, refreshToken },
      };
    },
  );

  if (!outcome.ok) {
    if (outcome.action.type === "family") {
      await revokeSessionFamily(outcome.action.familyId);
    } else {
      await revokeSessionById(outcome.action.sessionId);
    }
    throw new AppError(ErrorCode.UNAUTHORIZED);
  }

  return outcome.tokens;
}

export async function logoutSession(refreshToken?: string): Promise<void> {
  if (!refreshToken) return;

  try {
    const verified = await verifyRefreshToken(refreshToken);
    await revokeSessionById(verified.sessionId, verified.userId);
  } catch {
    // Clearing cookies still succeeds even if token is malformed/expired.
  }
}

export async function logoutAllUserSessions(userId: string): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    await revokeAllUserSessions(userId, undefined, transaction);
    await incrementUserTokenVersion(userId, transaction);
  });
}

export async function issueVerificationTokenForUser(
  userId: string,
  email: string,
  name: string,
): Promise<void> {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);

  await sequelize.transaction(async (transaction) => {
    await invalidateUnusedTokensForUser(
      userId,
      "email_verification",
      transaction,
    );
    await createUserToken(
      {
        userId,
        type: "email_verification",
        tokenHash,
        expiresAt,
      },
      transaction,
    );
  });

  await sendVerificationEmail(email, name, rawToken);
}

export async function resendVerificationEmail(userId: string): Promise<void> {
  const user = await findUserById(userId);
  if (!user || !user.isActive) {
    throw new AppError(ErrorCode.UNAUTHORIZED);
  }

  if (user.emailVerifiedAt !== null) {
    throw new AppError(ErrorCode.EMAIL_ALREADY_VERIFIED);
  }

  await issueVerificationTokenForUser(user.id, user.email, user.name);
}

export async function verifyEmailToken(
  rawToken: string,
): Promise<{ emailVerifiedAt: Date }> {
  const tokenHash = hashToken(rawToken.trim());

  return sequelize.transaction(async (transaction) => {
    const record = await findValidUserTokenByHash(
      tokenHash,
      "email_verification",
      transaction,
    );

    if (!record) {
      throw new AppError(ErrorCode.INVALID_OR_EXPIRED_TOKEN);
    }

    const user = await findUserById(record.userId, transaction);
    if (!user || !user.isActive) {
      throw new AppError(ErrorCode.INVALID_OR_EXPIRED_TOKEN);
    }

    const verifiedAt =
      user.emailVerifiedAt ??
      (await markUserEmailVerified(user.id, transaction));

    await markUserTokenUsed(record.id, transaction);

    return { emailVerifiedAt: verifiedAt };
  });
}

export async function requestPasswordReset(rawEmail: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  const user = await findUserByEmail(email);

  if (!user || !user.isActive) {
    // Return silently to prevent email enumeration.
    return;
  }

  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

  await sequelize.transaction(async (transaction) => {
    await invalidateUnusedTokensForUser(user.id, "password_reset", transaction);
    await createUserToken(
      {
        userId: user.id,
        type: "password_reset",
        tokenHash,
        expiresAt,
      },
      transaction,
    );
  });

  await sendPasswordResetEmail(user.email, user.name, rawToken);
}

export async function resetPasswordWithToken(
  rawToken: string,
  newPassword: string,
): Promise<void> {
  const tokenHash = hashToken(rawToken.trim());
  const passwordHash = await hashPassword(newPassword);

  await sequelize.transaction(async (transaction) => {
    const record = await findValidUserTokenByHash(
      tokenHash,
      "password_reset",
      transaction,
    );

    if (!record) {
      throw new AppError(ErrorCode.INVALID_OR_EXPIRED_TOKEN);
    }

    const user = await findUserById(record.userId, transaction);
    if (!user || !user.isActive) {
      throw new AppError(ErrorCode.INVALID_OR_EXPIRED_TOKEN);
    }

    await updateUserPasswordRecord(user.id, passwordHash, transaction);
    await markUserTokenUsed(record.id, transaction);
    await revokeAllUserSessions(user.id, undefined, transaction);
  });
}

export async function listUserSessions(
  userId: string,
  currentRefreshToken?: string,
): Promise<SessionSummary[]> {
  let currentSessionId: string | null = null;

  if (currentRefreshToken) {
    try {
      const verified = await verifyRefreshToken(currentRefreshToken);
      if (verified.userId === userId) {
        currentSessionId = verified.sessionId;
      }
    } catch {
      currentSessionId = null;
    }
  }

  const sessions = await listActiveUserSessions(userId);

  return sessions.map((session) => ({
    id: session.id,
    userAgent: session.userAgent,
    ipAddress: session.ipAddress,
    lastUsedAt: session.lastUsedAt,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    isCurrent: session.id === currentSessionId,
  }));
}

export async function revokeUserSession(
  userId: string,
  sessionId: string,
  currentRefreshToken?: string,
): Promise<{ revokedCurrent: boolean }> {
  let currentSessionId: string | null = null;

  if (currentRefreshToken) {
    try {
      const verified = await verifyRefreshToken(currentRefreshToken);
      if (verified.userId === userId) {
        currentSessionId = verified.sessionId;
      }
    } catch {
      currentSessionId = null;
    }
  }

  const affected = await revokeSessionById(sessionId, userId);
  if (affected === 0) {
    throw new AppError(ErrorCode.SESSION_NOT_FOUND);
  }

  return {
    revokedCurrent: sessionId === currentSessionId,
  };
}
