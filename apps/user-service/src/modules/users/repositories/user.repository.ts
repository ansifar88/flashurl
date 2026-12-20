import { literal, Op, type Transaction } from "sequelize";
import { User } from "../models/user.model";

interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
}

export async function createUser(
  data: CreateUserData,
  transaction?: Transaction,
): Promise<User> {
  return User.create(
    {
      ...data,
      role: "user",
    },
    ...(transaction ? [{ transaction }] : []),
  );
}

export async function findUserById(
  id: string,
  transaction?: Transaction,
): Promise<User | null> {
  return User.findByPk(id, {
    ...(transaction
      ? {
          transaction,
          lock: transaction.LOCK.UPDATE,
        }
      : {}),
  });
}

export async function findUserByEmail(
  email: string,
  transaction?: Transaction,
): Promise<User | null> {
  return User.findOne({
    where: { email },
    ...(transaction ? { transaction } : {}),
  });
}

export async function findOtherUserByEmail(
  email: string,
  excludeUserId: string,
  transaction?: Transaction,
): Promise<User | null> {
  return User.findOne({
    where: {
      email,
      id: { [Op.ne]: excludeUserId },
    },
    ...(transaction ? { transaction } : {}),
  });
}

export async function updateUserProfileRecord(
  userId: string,
  data: {
    name?: string;
    email?: string;
    emailVerifiedAt?: Date | null;
  },
  transaction: Transaction,
): Promise<void> {
  await User.update(data, {
    where: { id: userId },
    transaction,
  });
}

export async function updateUserPasswordRecord(
  userId: string,
  passwordHash: string,
  transaction: Transaction,
): Promise<void> {
  await User.update(
    {
      passwordHash,
      tokenVersion: literal("token_version + 1"),
    },
    {
      where: { id: userId },
      transaction,
    },
  );
}

export async function incrementUserTokenVersion(
  userId: string,
  transaction?: Transaction,
): Promise<void> {
  await User.update(
    {
      tokenVersion: literal("token_version + 1"),
    },
    {
      where: { id: userId },
      ...(transaction ? { transaction } : {}),
    },
  );
}

export async function markUserEmailVerified(
  userId: string,
  transaction: Transaction,
): Promise<Date> {
  const verifiedAt = new Date();
  await User.update(
    { emailVerifiedAt: verifiedAt },
    {
      where: { id: userId, emailVerifiedAt: null },
      transaction,
    },
  );
  return verifiedAt;
}

export async function deactivateUserRecord(
  userId: string,
  transaction: Transaction,
): Promise<void> {
  await User.update(
    {
      isActive: false,
      tokenVersion: literal("token_version + 1"),
    },
    {
      where: { id: userId },
      transaction,
    },
  );
}
