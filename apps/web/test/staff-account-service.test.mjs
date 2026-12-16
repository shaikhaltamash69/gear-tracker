import assert from "node:assert/strict";
import test from "node:test";

import { createStaffAccount } from "../lib/staff-account-service.mjs";

const input = (overrides = {}) => ({
  neonAdminRole: "admin",
  cookie: "session-cookie",
  authBaseUrl: "https://example.neon.tech/auth",
  name: "Camera Staff",
  email: "staff@example.com",
  appRole: "staff",
  temporaryPassword: "one-time-secret",
  createLogin: async () => ({ data: { user: { id: "created-user-id" } } }),
  removeLogin: async () => {},
  createProfile: async ({ id, role }) => ({ id, role }),
  ...overrides,
});

test("a caller without the Neon admin role gets 403 and cannot create a login", async () => {
  let calls = 0;
  const result = await createStaffAccount(input({
    neonAdminRole: "user",
    createLogin: async () => { calls += 1; throw new Error("must not be called"); },
  }));

  assert.equal(result.status, 403);
  assert.equal(calls, 0);
});

test("a duplicate email gets a clear conflict response", async () => {
  const result = await createStaffAccount(input({
    createLogin: async () => ({ error: { status: 422 } }),
  }));

  assert.equal(result.status, 409);
  assert.match(result.body.error, /already exists/i);
});

test("failed profile insert requests Neon Auth to remove the created login", async () => {
  const calls = [];
  const result = await createStaffAccount(input({
    createProfile: async () => { throw new Error("database unavailable"); },
    createLogin: async (user) => { calls.push({ type: "create", user }); return { data: { user: { id: "created-user-id" } } }; },
    removeLogin: async (userId) => { calls.push({ type: "remove", userId }); },
  }));

  assert.equal(result.status, 500);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].type, "create");
  assert.equal(calls[0].user.role, "user");
  assert.deepEqual(calls[1], { type: "remove", userId: "created-user-id" });
});

test("the temporary password is returned only after profile creation succeeds", async () => {
  const result = await createStaffAccount(input());
  assert.equal(result.status, 201);
  assert.equal(result.body.temporaryPassword, "one-time-secret");
});
