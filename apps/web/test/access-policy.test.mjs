import assert from "node:assert/strict";
import test from "node:test";

import { authorizeApiRequest } from "../lib/auth/access-policy.mjs";

const signedIn = async () => ({ id: "11111111-1111-4111-8111-111111111111" });

test("a signed-in user without a profile gets 403 before the handler can read data", async () => {
  let profileLookupCount = 0;
  const result = await authorizeApiRequest({
    getSessionUser: signedIn,
    findProfile: async () => {
      profileLookupCount += 1;
      return null;
    },
  });

  assert.deepEqual(result, { ok: false, status: 403 });
  assert.equal(profileLookupCount, 1);
});

test("an inactive profile gets 403", async () => {
  const result = await authorizeApiRequest({
    getSessionUser: signedIn,
    findProfile: async () => ({ role: "staff", active: false }),
  });

  assert.deepEqual(result, { ok: false, status: 403 });
});

test("staff cannot enter an admin-only API route", async () => {
  const result = await authorizeApiRequest({
    getSessionUser: signedIn,
    findProfile: async () => ({ role: "staff", active: true }),
    allowedRoles: ["admin"],
  });

  assert.deepEqual(result, { ok: false, status: 403 });
});

test("active staff can use staff routes", async () => {
  const result = await authorizeApiRequest({
    getSessionUser: signedIn,
    findProfile: async () => ({ role: "staff", active: true }),
  });

  assert.equal(result.ok, true);
});
