import { Op, type Transaction } from "sequelize";
import { RefreshSession } from "../models/refresh-session.model";

export interface CreateRefreshSessionData {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
}

export async function createRefreshSession(
  data: CreateRefreshSessionData,
  transaction?: Transaction,
): Promise<RefreshSession> {
  const now = new Date();
  return RefreshSession.create(
    {
      ...data,
      lastUsedAt: now,
      createdAt: now,
    },
    ...(transaction ? [{ transaction }] : []),
  );
}

export async function findRefreshSessionById(
  id: string,
  transaction?: Transaction,
): Promise<RefreshSession | null> {
  return RefreshSession.findByPk(id, {
    ...(transaction
      ? {
          transaction,
          lock: transaction.LOCK.UPDATE,
        }
      : {}),
  });
}

export async function markSessionRotated(
  sessionId: string,
  replacedById: string,
  transaction: Transaction,
): Promise<void> {
  const now = new Date();
  await RefreshSession.update(
    {
      revokedAt: now,
      replacedById,
      lastUsedAt: now,
    },
    {
      where: { id: sessionId },
      transaction,
    },
  );
}

export async function revokeSessionById(
  sessionId: string,
  userId?: string,
  transaction?: Transaction,
): Promise<number> {
  const [affected] = await RefreshSession.update(
    { revokedAt: new Date() },
    {
      where: {
        id: sessionId,
        ...(userId ? { userId } : {}),
        revokedAt: null,
      },
      ...(transaction ? { transaction } : {}),
    },
  );
  return affected;
}

export async function revokeSessionFamily(
  familyId: string,
  transaction?: Transaction,
): Promise<number> {
  const [affected] = await RefreshSession.update(
    { revokedAt: new Date() },
    {
      where: {
        familyId,
        revokedAt: null,
      },
      ...(transaction ? { transaction } : {}),
    },
  );
  return affected;
}

export async function revokeAllUserSessions(
  userId: string,
  exceptSessionId?: string,
  transaction?: Transaction,
): Promise<number> {
  const [affected] = await RefreshSession.update(
    { revokedAt: new Date() },
    {
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { [Op.ne]: exceptSessionId } } : {}),
      },
      ...(transaction ? { transaction } : {}),
    },
  );
  return affected;
}

export async function listActiveUserSessions(
  userId: string,
): Promise<RefreshSession[]> {
  return RefreshSession.findAll({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { [Op.gt]: new Date() },
    },
    order: [["lastUsedAt", "DESC"]],
    limit: 50,
  });
}
