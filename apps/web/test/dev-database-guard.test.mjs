import assert from "node:assert/strict";
import test from "node:test";

import { assertDevDatabase } from "../../../scripts/assert-dev-database.mjs";

const expectedHost = "ep-gear-dev-pooler.us-east-2.aws.neon.tech";
const databaseUrl = `postgresql://user:password@${expectedHost}/neondb`;

test("dev database guard allows only the marked dev branch and exact expected host", () => {
  assert.doesNotThrow(() => assertDevDatabase({ branch: "dev", databaseUrl, expectedHost }));
});

test("dev database guard refuses a non-dev branch", () => {
  assert.throws(() => assertDevDatabase({ branch: "main", databaseUrl, expectedHost }), /NEON_BRANCH=dev/);
});

test("dev database guard refuses a URL on another host without printing it", () => {
  assert.throws(
    () => assertDevDatabase({ branch: "dev", databaseUrl, expectedHost: "ep-production.neon.tech" }),
    (error) => error.message.includes("does not match") && !error.message.includes("password"),
  );
});

test("dev database guard requires the expected hostname", () => {
  assert.throws(() => assertDevDatabase({ branch: "dev", databaseUrl, expectedHost: "" }), /DEV_DB_HOST/);
});
