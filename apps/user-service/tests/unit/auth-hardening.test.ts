import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  generateOpaqueToken,
  hashToken,
  safeHashEqual,
} from "../../src/utils/crypto";
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from "../../src/modules/users/validators/account.schemas";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "../../src/modules/auth/validators/auth.schemas";

describe("token crypto helpers", () => {
  it("generates unique opaque tokens and deterministic SHA-256 hashes", () => {
    const t1 = generateOpaqueToken();
    const t2 = generateOpaqueToken();

    assert.notEqual(t1, t2);
    assert.ok(t1.length >= 32);

    const h1 = hashToken(t1);
    const h2 = hashToken(t1);
    const h3 = hashToken(t2);

    assert.equal(h1.length, 64);
    assert.equal(safeHashEqual(h1, h2), true);
    assert.equal(safeHashEqual(h1, h3), false);
  });
});

describe("account self-service validation schemas", () => {
  it("validates updateProfileSchema requires at least one field", () => {
    assert.equal(updateProfileSchema.safeParse({}).success, false);
    assert.equal(
      updateProfileSchema.safeParse({ name: "Alice" }).success,
      true,
    );
    assert.equal(
      updateProfileSchema.safeParse({ email: "alice@example.com" }).success,
      true,
    );
  });

  it("rejects matching current and new passwords in changePasswordSchema", () => {
    const same = changePasswordSchema.safeParse({
      currentPassword: "Password123!",
      newPassword: "Password123!",
    });
    assert.equal(same.success, false);

    const valid = changePasswordSchema.safeParse({
      currentPassword: "Password123!",
      newPassword: "NewPassword456!",
    });
    assert.equal(valid.success, true);
  });

  it("validates deleteAccountSchema, forgotPasswordSchema, resetPasswordSchema, and verifyEmailSchema", () => {
    assert.equal(deleteAccountSchema.safeParse({ password: "" }).success, false);
    assert.equal(
      deleteAccountSchema.safeParse({ password: "Password123!" }).success,
      true,
    );
    assert.equal(
      forgotPasswordSchema.safeParse({ email: "user@example.com" }).success,
      true,
    );
    assert.equal(
      resetPasswordSchema.safeParse({
        token: "a".repeat(32),
        newPassword: "Password123!",
      }).success,
      true,
    );
    assert.equal(
      verifyEmailSchema.safeParse({ token: "short" }).success,
      false,
    );
  });
});
