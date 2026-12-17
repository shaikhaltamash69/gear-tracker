import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { assertDevDatabase } from "./assert-dev-database.mjs";

assertDevDatabase({
  branch: process.env.NEON_BRANCH,
  databaseUrl: process.env.DATABASE_URL,
  expectedHost: process.env.DEV_DB_HOST,
});

const [{ and, eq, inArray }, { clients, items, jobItems, jobs, profiles }, operations, dbModule] = await Promise.all([
  import("drizzle-orm"),
  import("../db/schema.ts"),
  import("../apps/web/lib/gear-operations.ts"),
  import("../apps/web/lib/transactional-db.ts"),
]);
const db = dbModule.getTransactionalDb();
const { checkOutItems, checkInItem, GearOperationError } = operations;
const fixtureName = `TEST TASK2 ${randomUUID()}`;
const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
const fixtureItemIds = [];
const fixtureJobIds = [];
let actorId;

try {
  const [actor] = await db.select({ id: profiles.id }).from(profiles)
    .where(eq(profiles.active, true)).limit(1);
  assert.ok(actor, "Dev database needs at least one active Gear Tracker profile.");
  actorId = actor.id;

  const [clientA] = await db.insert(clients).values({ name: `${fixtureName} Client A` }).returning();
  const [clientB] = await db.insert(clients).values({ name: `${fixtureName} Client B` }).returning();
  assert.ok(clientA && clientB);

  const createdItems = await db.insert(items).values(Array.from({ length: 22 }, (_, index) => ({
    name: `${fixtureName} item ${String(index + 1).padStart(2, "0")}`,
    category: index < 5 ? "camera" : index < 10 ? "mattebox" : "follow focus",
    status: index === 16 ? "maintenance" : "available",
  }))).returning({ id: items.id, assetTag: items.assetTag });
  fixtureItemIds.push(...createdItems.map((item) => item.id));
  const acceptanceIds = createdItems.slice(0, 15).map((item) => item.id);

  const acceptanceEvent = randomUUID();
  const checkoutInput = {
    clientEventId: acceptanceEvent,
    itemIds: acceptanceIds,
    clientId: clientA.id,
    shootName: `${fixtureName} acceptance shoot`,
    collectedByName: "Test Collector",
    collectedByPhone: "+10000000000",
    dueAt,
    userId: actorId,
    method: "manual",
  };
  const checkedOut = await checkOutItems(checkoutInput);
  fixtureJobIds.push(checkedOut.job.id);
  assert.equal(checkedOut.replayed, false);
  const replay = await checkOutItems(checkoutInput);
  assert.equal(replay.replayed, true, "same checkout event must replay without duplication");
  await assert.rejects(
    checkOutItems({ ...checkoutInput, shootName: `${fixtureName} changed retry payload` }),
    (error) => error instanceof GearOperationError && error.code === "event_reused",
  );

  for (const itemId of acceptanceIds.slice(0, 14)) {
    await checkInItem({ clientEventId: randomUUID(), itemId, userId: actorId, method: "manual", outcome: "returned" });
  }
  const [stillOut] = await db.select({ itemId: jobItems.itemId, status: jobItems.status })
    .from(jobItems).where(and(eq(jobItems.jobId, checkedOut.job.id), eq(jobItems.status, "out"))).limit(1);
  assert.ok(stillOut, "14 of 15 returned must leave one item out");

  await assert.rejects(
    checkOutItems({ ...checkoutInput, clientEventId: randomUUID(), itemIds: [stillOut.itemId], clientId: clientB.id, shootName: `${fixtureName} competing client` }),
    (error) => error instanceof GearOperationError && error.code === "item_already_out" &&
      error.message.includes(`${fixtureName} Client A`) && error.message.includes(`${fixtureName} acceptance shoot`) &&
      error.message.includes(new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric",
        hour: "numeric", minute: "2-digit", hour12: true,
      }).format(dueAt)),
  );
  await checkInItem({ clientEventId: randomUUID(), itemId: stillOut.itemId, userId: actorId, method: "manual", outcome: "returned" });
  const [closedJob] = await db.select({ status: jobs.status }).from(jobs).where(eq(jobs.id, checkedOut.job.id)).limit(1);
  assert.equal(closedJob?.status, "closed");

  // Two separate pool transactions race for one available item. Its row lock
  // and the partial unique index must allow exactly one checkout.
  const raceItemId = createdItems[15].id;
  const race = await Promise.allSettled(["A", "B"].map((suffix) => checkOutItems({
    ...checkoutInput,
    clientEventId: randomUUID(),
    itemIds: [raceItemId],
    shootName: `${fixtureName} race ${suffix}`,
  })));
  assert.equal(race.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(race.filter((result) => result.status === "rejected").length, 1);
  const successful = race.find((result) => result.status === "fulfilled");
  const successfulJob = successful?.status === "fulfilled" ? successful.value.job : null;
  assert.ok(successfulJob);
  fixtureJobIds.push(successfulJob.id);
  await checkInItem({ clientEventId: randomUUID(), itemId: raceItemId, userId: actorId, method: "manual", outcome: "returned" });

  const concurrentJobItems = [createdItems[18].id, createdItems[19].id, createdItems[20].id];
  const concurrentJob = await checkOutItems({
    ...checkoutInput,
    clientEventId: randomUUID(),
    itemIds: concurrentJobItems,
    shootName: `${fixtureName} concurrent final returns`,
  });
  fixtureJobIds.push(concurrentJob.job.id);
  const duplicateCheckIn = {
    clientEventId: randomUUID(), itemId: concurrentJobItems[0], userId: actorId, method: "manual", outcome: "returned",
  };
  const duplicateResults = await Promise.all([
    checkInItem(duplicateCheckIn),
    checkInItem(duplicateCheckIn),
  ]);
  assert.equal(duplicateResults.filter((result) => result.replayed).length, 1, "simultaneous duplicate check-in must replay once");

  const concurrentLastItems = concurrentJobItems.slice(1);
  const concurrentReturns = await Promise.all(concurrentLastItems.map((itemId) => checkInItem({
    clientEventId: randomUUID(), itemId, userId: actorId, method: "manual", outcome: "returned",
  })));
  assert.equal(concurrentReturns.length, 2);
  const [concurrentClosedJob] = await db.select({ status: jobs.status }).from(jobs)
    .where(eq(jobs.id, concurrentJob.job.id)).limit(1);
  assert.equal(concurrentClosedJob?.status, "closed", "concurrent returns of a job's last two items must close it");

  const rollbackAvailable = createdItems[17].id;
  const rollbackUnavailable = createdItems[16].id;
  await assert.rejects(checkOutItems({
    ...checkoutInput,
    clientEventId: randomUUID(),
    itemIds: [rollbackAvailable, rollbackUnavailable],
  }), (error) => error instanceof GearOperationError && error.code === "item_unavailable");
  const rollbackState = await db.select({ id: items.id, status: items.status }).from(items)
    .where(inArray(items.id, [rollbackAvailable, rollbackUnavailable]));
  assert.equal(rollbackState.find((item) => item.id === rollbackAvailable)?.status, "available");
  assert.equal(rollbackState.find((item) => item.id === rollbackUnavailable)?.status, "maintenance");

  // Force a database enum error only after the job, item status and job-item
  // writes have run. The transaction must roll all of them back.
  const rollbackEvent = randomUUID();
  await assert.rejects(checkOutItems({
    ...checkoutInput,
    clientEventId: rollbackEvent,
    itemIds: [rollbackAvailable],
    shootName: `${fixtureName} transaction rollback`,
    method: "invalid-method",
  }));
  const [postRollbackItem] = await db.select({ status: items.status }).from(items).where(eq(items.id, rollbackAvailable)).limit(1);
  const rolledBackJobs = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.shootName, `${fixtureName} transaction rollback`));
  assert.equal(postRollbackItem?.status, "available");
  assert.equal(rolledBackJobs.length, 0);

  const missingItemId = createdItems[15].id;
  const missingCheckout = await checkOutItems({
    ...checkoutInput,
    clientEventId: randomUUID(),
    itemIds: [missingItemId],
    shootName: `${fixtureName} missing item test`,
  });
  fixtureJobIds.push(missingCheckout.job.id);
  await assert.rejects(
    checkInItem({ clientEventId: randomUUID(), itemId: missingItemId, userId: actorId, method: "manual", outcome: "missing" }),
    (error) => error instanceof GearOperationError && error.code === "missing_note_required",
  );
  await checkInItem({ clientEventId: randomUUID(), itemId: missingItemId, userId: actorId, method: "manual", outcome: "missing", note: "Integration test missing item" });
  const [missingJob] = await db.select({ status: jobs.status }).from(jobs).where(eq(jobs.id, missingCheckout.job.id)).limit(1);
  assert.equal(missingJob?.status, "closed");

  console.log("Gear operation integration checks passed on the guarded Neon dev database.");
  console.log("Created labeled TEST TASK2 rows and append-only scan history; no existing records were modified.");
} finally {
  if (fixtureItemIds.length) {
    // Keep the append-only audit references valid, but retire fixture inventory
    // and close any test job left open if an assertion failed partway through.
    await db.update(items).set({ status: "retired" }).where(inArray(items.id, fixtureItemIds)).catch(() => {});
    const openFixtures = await db.select({ jobId: jobItems.jobId })
      .from(jobItems).where(and(inArray(jobItems.itemId, fixtureItemIds), eq(jobItems.status, "out"))).catch(() => []);
    for (const fixture of openFixtures) {
      await db.update(jobItems).set({ status: "missing", returnedAt: new Date(), notes: "Integration test cleanup" })
        .where(and(eq(jobItems.jobId, fixture.jobId), inArray(jobItems.itemId, fixtureItemIds), eq(jobItems.status, "out"))).catch(() => {});
      await db.update(jobs).set({ status: "closed", closedAt: new Date() }).where(eq(jobs.id, fixture.jobId)).catch(() => {});
    }
    if (fixtureJobIds.length) {
      await db.update(jobs).set({ status: "closed", closedAt: new Date() }).where(inArray(jobs.id, fixtureJobIds)).catch(() => {});
    }
  }
  await dbModule.closeTransactionalDb();
}
