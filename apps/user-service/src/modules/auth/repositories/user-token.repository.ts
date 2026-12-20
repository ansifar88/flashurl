import { Op, type Transaction } from "sequelize";
import { UserToken, type UserTokenType } from "../models/user-token.model";

export async function invalidateUnusedTokensForUser(
  userId: string,
  type: UserTokenType,
  transaction?: Transaction,
): Promise<void> {
  await UserToken.update(
    { usedAt: new Date() },
    {
      where: {
        userId,
        type,
        usedAt: null,
      },
      ...(transaction ? { transaction } : {}),
    },
  );
}

export async function createUserToken(
  data: {
    userId: string;
    type: UserTokenType;
    tokenHash: string;
    expiresAt: Date;
  },
  transaction?: Transaction,
): Promise<UserToken> {
  return UserToken.create(
    {
      ...data,
      createdAt: new Date(),
    },
    ...(transaction ? [{ transaction }] : []),
  );
}

export async function findValidUserTokenByHash(
  tokenHash: string,
  type: UserTokenType,
  transaction?: Transaction,
): Promise<UserToken | null> {
  return UserToken.findOne({
    where: {
      tokenHash,
      type,
      usedAt: null,
      expiresAt: { [Op.gt]: new Date() },
    },
    ...(transaction
      ? {
          transaction,
          lock: transaction.LOCK.UPDATE,
        }
      : {}),
  });
}

export async function markUserTokenUsed(
  tokenId: string,
  transaction: Transaction,
): Promise<void> {
  await UserToken.update(
    { usedAt: new Date() },
    {
      where: { id: tokenId },
      transaction,
    },
  );
}
