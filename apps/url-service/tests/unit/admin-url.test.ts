import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { adminUpdateUrlStatusSchema } from "../../src/modules/urls/services/admin-url.service";

describe("admin URL moderation schemas", () => {
  it("validates boolean isActive status updates", () => {
    assert.equal(adminUpdateUrlStatusSchema.safeParse({ isActive: false }).success, true);
    assert.equal(adminUpdateUrlStatusSchema.safeParse({ isActive: true }).success, true);
    assert.equal(adminUpdateUrlStatusSchema.safeParse({ isActive: 1 }).success, false);
  });
});
