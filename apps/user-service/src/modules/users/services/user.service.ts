import { randomUUID } from "node:crypto";
import { UniqueConstraintError } from "sequelize";
import { AppError, ErrorCode } from "@flashurl/errors";

import { env } from "../../../config/env";
import { sequelize } from "../../../infrastructure/database/connection";
import {
  createUser,
  deactivateUserRecord,
  findOtherUserByEmail,
  findUserById,
  updateUserPasswordRecord,
  updateUserProfileRecord,
} from "../repositories/user.repository";
import type { UserRole } from "../models/user.model";
import { revokeAllUserSessions } from "../../auth/repositories/session.repository";
import {
  issueSessionTokens,
  issueVerificationTokenForUser,
  type RequestMetadata,
} from "../../auth/services/auth.service";
import { hashPassword, verifyPassword } from "../../auth/utils/password";
import { verifyRefreshToken } from "../../auth/utils/token";

interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export interface UserProfileView {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  emailVerifiedAt: Date | null;
  createdAt: Date;
}

export async function registerUser(
  input: RegisterUserInput,
): Promise<UserProfileView> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();

  const passwordHash = await hashPassword(input.password);

  try {
    const user = await createUser({
      name,
      email,
      passwordHash,
    });

    // Best-effort verification email; registration succeeds even if mail delivery fails.
    try {
      await issueVerificationTokenForUser(user.id, user.email, user.name);
    } catch (mailError) {
      console.error("[Register] Failed to issue verification email:", mailError);
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      emailVerifiedAt: user.emailVerifiedAt,
      createdAt: user.createdAt,
    };
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw new AppError(ErrorCode.EMAIL_ALREADY_EXISTS);
    }

    throw error;
  }
}

export async function updateUserProfile(
  userId: string,
  input: { name?: string; email?: string },
): Promise<UserProfileView> {
  const trimmedName = input.name?.trim();
  const normalizedEmail = input.email?.trim().toLowerCase();

  const result = await sequelize.transaction(async (transaction) => {
    const user = await findUserById(userId, transaction);
    if (!user || !user.isActive) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    const updateData: {
      name?: string;
      email?: string;
      emailVerifiedAt?: Date | null;
    } = {};

    if (trimmedName !== undefined) {
      updateData.name = trimmedName;
    }

    let emailChanged = false;
    if (normalizedEmail !== undefined && normalizedEmail !== user.email) {
      const existing = await findOtherUserByEmail(
        normalizedEmail,
        userId,
        transaction,
      );
      if (existing) {
        throw new AppError(ErrorCode.EMAIL_ALREADY_EXISTS);
      }
      updateData.email = normalizedEmail;
      updateData.emailVerifiedAt = null;
      emailChanged = true;
    }

    if (Object.keys(updateData).length > 0) {
      await updateUserProfileRecord(userId, updateData, transaction);
    }

    const updated = await findUserById(userId, transaction);
    if (!updated) {
      throw new AppError(ErrorCode.USER_NOT_FOUND);
    }

    return {
      profile: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        isActive: updated.isActive,
        emailVerifiedAt: updated.emailVerifiedAt,
        createdAt: updated.createdAt,
      },
      emailChanged,
    };
  });

  if (result.emailChanged) {
    try {
      await issueVerificationTokenForUser(
        result.profile.id,
        result.profile.email,
        result.profile.name,
      );
    } catch (mailError) {
      console.error("[Profile] Failed to send verification email:", mailError);
    }
  }

  return result.profile;
}

export async function changeUserPassword(
  userId: string,
  input: { currentPassword: string; newPassword: string },
  currentRefreshToken?: string,
  metadata: RequestMetadata = { userAgent: null, ipAddress: null },
): Promise<{ accessToken: string; refreshToken: string }> {
  const newHash = await hashPassword(input.newPassword);

  let currentFamilyId: string | null = null;
  if (currentRefreshToken) {
    try {
      const verified = await verifyRefreshToken(currentRefreshToken);
      if (verified.userId === userId) {
        currentFamilyId = verified.familyId;
      }
    } catch {
      currentFamilyId = null;
    }
  }

  return sequelize.transaction(async (transaction) => {
    const user = await findUserById(userId, transaction);
    if (!user || !user.isActive) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    const valid = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!valid) {
      throw new AppError(ErrorCode.INVALID_CURRENT_PASSWORD);
    }

    await updateUserPasswordRecord(user.id, newHash, transaction);
    await revokeAllUserSessions(user.id, undefined, transaction);

    const updatedUser = await findUserById(user.id, transaction);
    const nextTokenVersion = updatedUser?.tokenVersion ?? user.tokenVersion + 1;

    // Issue fresh tokens for the active device while keeping all other devices logged out.
    const { accessToken, refreshToken } = await issueSessionTokens(
      user.id,
      nextTokenVersion,
      currentFamilyId ?? randomUUID(),
      metadata,
      transaction,
    );

    return { accessToken, refreshToken };
  });
}

export async function deactivateUserAccount(
  userId: string,
  password: string,
  accessToken?: string,
): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    const user = await findUserById(userId, transaction);
    if (!user || !user.isActive) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    const valid = await verifyPassword(user.passwordHash, password);
    if (!valid) {
      throw new AppError(ErrorCode.INVALID_CURRENT_PASSWORD);
    }

    await deactivateUserRecord(user.id, transaction);
    await revokeAllUserSessions(user.id, undefined, transaction);
  });

  // Best-effort deactivation of the user's URLs in url-service so redirects stop immediately.
  if (accessToken) {
    try {
      const baseUrl = env.URL_SERVICE_INTERNAL_URL.replace(/\/+$/, "");
      await fetch(`${baseUrl}/internal/urls/user-deactivated`, {
        method: "POST",
        headers: {
          Cookie: `${env.ACCESS_TOKEN_COOKIE_NAME}=${accessToken}`,
        },
        signal: AbortSignal.timeout(4_000),
      });
    } catch (error) {
      console.error(
        "[Deactivate] Failed to notify URL service of account deactivation:",
        error,
      );
    }
  }
}
