import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  createAuditLogBodySchema,
  updateUserStatusBodySchema,
} from "../../src/modules/admin/services/admin.service";

describe("admin RBAC schemas", () => {
  it("validates updateUserStatusBodySchema boolean isActive", () => {
    assert.equal(updateUserStatusBodySchema.safeParse({ isActive: false }).success, true);
    assert.equal(updateUserStatusBodySchema.safeParse({ isActive: true }).success, true);
    assert.equal(updateUserStatusBodySchema.safeParse({ isActive: "true" }).success, false);
    assert.equal(updateUserStatusBodySchema.safeParse({}).success, false);
  });

  it("validates createAuditLogBodySchema payload fields", () => {
    assert.equal(
      createAuditLogBodySchema.safeParse({
        action: "url.status.updated",
        targetType: "url",
        targetId: "abc",
        targetLabel: "/demo",
        metadata: { isActive: false },
      }).success,
      true,
    );

    assert.equal(
      createAuditLogBodySchema.safeParse({
        action: "",
        targetType: "url",
      }).success,
      false,
    );
  });
});
