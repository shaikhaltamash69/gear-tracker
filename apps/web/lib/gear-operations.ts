import { and, eq, inArray, sql } from "drizzle-orm";
import { getTransactionalDb } from "./transactional-db.ts";
import { clients, items, jobItems, jobs, scanLog } from "../../../db/schema.ts";

type TxDb = ReturnType<typeof getTransactionalDb>;
type ScanMethod = "qr" | "nfc" | "barcode" | "manual";

export class GearOperationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "GearOperationError";
    this.status = status;
    this.code = code;
  }
}

function isSameCheckoutRequest(job: typeof jobs.$inferSelect, input: CheckoutInput, itemIds: string[]) {
  const requestedDueAt = input.dueAt.getTime();
  return job.clientId === input.clientId &&
    job.shootName === input.shootName &&
    job.location === (input.location ?? null) &&
    job.collectedByName === input.collectedByName &&
    job.collectedByPhone === input.collectedByPhone &&
    job.dueAt.getTime() === requestedDueAt &&
    itemIds.length > 0;
}

function formatDueAtInIndia(dueAt: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(dueAt);
}

type CheckoutInput = {
  clientEventId: string;
  itemIds: string[];
  clientId: string;
  shootName: string;
  location?: string | null;
  collectedByName: string;
  collectedByPhone: string;
  dueAt: Date;
  userId: string;
  method: ScanMethod;
};

export async function checkOutItems(input: CheckoutInput, db: TxDb = getTransactionalDb()) {
  const itemIds = [...new Set(input.itemIds)].sort();
  if (itemIds.length === 0) throw new GearOperationError("Scan at least one item.", 400, "empty_checkout");

  return db.transaction(async (tx) => {
    const prior = await tx.select({ itemId: scanLog.itemId, jobId: scanLog.jobId, action: scanLog.action })
      .from(scanLog).where(eq(scanLog.clientEventId, input.clientEventId));
    if (prior.length) {
      const priorIds = prior.map((row) => row.itemId).filter((id): id is string => Boolean(id)).sort();
      if (prior.some((row) => row.action !== "check_out") || priorIds.join(",") !== itemIds.join(",")) {
        throw new GearOperationError("This scan event was already used for a different request.", 409, "event_reused");
      }
      const jobId = prior[0]?.jobId;
      const [existingJob] = jobId ? await tx.select().from(jobs).where(eq(jobs.id, jobId)).limit(1) : [];
      if (!existingJob) throw new GearOperationError("The earlier checkout record could not be found.", 409, "replay_missing_job");
      if (!isSameCheckoutRequest(existingJob, input, itemIds)) {
        throw new GearOperationError("This scan event was already used for a different checkout.", 409, "event_reused");
      }
      return { job: existingJob, itemIds, replayed: true };
    }

    const selected = await tx.select({ id: items.id, name: items.name, assetTag: items.assetTag, status: items.status })
      .from(items).where(inArray(items.id, itemIds)).orderBy(items.id).for("update");
    if (selected.length !== itemIds.length) {
      const found = new Set(selected.map((item) => item.id));
      const missingId = itemIds.find((id) => !found.has(id));
      throw new GearOperationError(`Item ${missingId ?? "unknown"} was not found. Refresh the item list and try again.`, 404, "item_not_found");
    }

    const [client] = await tx.select({ id: clients.id }).from(clients).where(eq(clients.id, input.clientId)).limit(1);
    if (!client) throw new GearOperationError("That client was not found. Refresh the client list and try again.", 404, "client_not_found");

    const unavailable = selected.find((item) => item.status !== "available");
    if (unavailable) {
      // A concurrent retry can have passed the first idempotency read before
      // waiting for the item lock. Recheck after acquiring the lock.
      const retryRows = await tx.select({ itemId: scanLog.itemId, jobId: scanLog.jobId, action: scanLog.action })
        .from(scanLog).where(eq(scanLog.clientEventId, input.clientEventId));
      if (retryRows.length) {
        const retryIds = retryRows.map((row) => row.itemId).filter((id): id is string => Boolean(id)).sort();
        if (retryRows.every((row) => row.action === "check_out") && retryIds.join(",") === itemIds.join(",")) {
          const jobId = retryRows[0]?.jobId;
          const [existingJob] = jobId ? await tx.select().from(jobs).where(eq(jobs.id, jobId)).limit(1) : [];
          if (existingJob && isSameCheckoutRequest(existingJob, input, itemIds)) return { job: existingJob, itemIds, replayed: true };
        }
        throw new GearOperationError("This scan event was already used for a different request.", 409, "event_reused");
      }
      if (unavailable.status === "out") {
        const [open] = await tx.select({ client: clients.name, shoot: jobs.shootName, dueAt: jobs.dueAt })
          .from(jobItems).innerJoin(jobs, eq(jobItems.jobId, jobs.id)).innerJoin(clients, eq(jobs.clientId, clients.id))
          .where(and(eq(jobItems.itemId, unavailable.id), eq(jobItems.status, "out"))).limit(1);
        throw new GearOperationError(
          `${unavailable.assetTag} is already out${open ? ` with ${open.client}, for ${open.shoot}, due ${formatDueAtInIndia(open.dueAt)}` : ""}.`,
          409,
          "item_already_out",
        );
      }
      throw new GearOperationError(`${unavailable.assetTag} is ${unavailable.status} and cannot be sent out.`, 409, "item_unavailable");
    }

    const [job] = await tx.insert(jobs).values({
      clientId: input.clientId,
      shootName: input.shootName,
      location: input.location ?? null,
      collectedByName: input.collectedByName,
      collectedByPhone: input.collectedByPhone,
      dueAt: input.dueAt,
      status: "out",
      outAt: new Date(),
      createdBy: input.userId,
    }).returning();
    if (!job) throw new Error("Checkout job was not created.");

    await tx.update(items).set({ status: "out" }).where(inArray(items.id, itemIds));
    await tx.insert(jobItems).values(itemIds.map((itemId) => ({ jobId: job.id, itemId, status: "out" as const, outBy: input.userId })));
    await tx.insert(scanLog).values(itemIds.map((itemId) => ({
      clientEventId: input.clientEventId,
      itemId,
      jobId: job.id,
      action: "check_out" as const,
      method: input.method,
      userId: input.userId,
      scannedAt: new Date(),
    })));

    return { job, itemIds, replayed: false };
  });
}

type CheckinInput = {
  clientEventId: string;
  itemId: string;
  userId: string;
  method: ScanMethod;
  outcome: "returned" | "missing";
  condition?: "ok" | "damaged";
  note?: string | null;
};

export async function checkInItem(input: CheckinInput, db: TxDb = getTransactionalDb()) {
  if (input.outcome === "missing" && !input.note?.trim()) {
    throw new GearOperationError("Add a note before marking an item missing.", 400, "missing_note_required");
  }
  if (input.condition === "damaged" && !input.note?.trim()) {
    throw new GearOperationError("Add a note describing the damage.", 400, "damage_note_required");
  }

  return db.transaction(async (tx) => {
    const prior = await tx.select({ action: scanLog.action, jobId: scanLog.jobId })
      .from(scanLog).where(and(eq(scanLog.clientEventId, input.clientEventId), eq(scanLog.itemId, input.itemId))).limit(1);
    if (prior.length) {
      const action = input.outcome === "missing" ? "mark_missing" : input.condition === "damaged" ? "mark_damaged" : "check_in";
      if (prior[0]?.action !== action) throw new GearOperationError("This scan event was already used for a different action.", 409, "event_reused");
      return { jobId: prior[0].jobId, itemId: input.itemId, outcome: input.outcome, replayed: true };
    }

    const [openItem] = await tx.select({
      id: jobItems.id, jobId: jobItems.jobId, itemId: jobItems.itemId,
    }).from(jobItems).where(and(eq(jobItems.itemId, input.itemId), eq(jobItems.status, "out"))).limit(1).for("update");
    if (!openItem) {
      // A concurrent delivery of the same scan may have completed while this
      // transaction waited for the open job-item lock.
      const [completed] = await tx.select({ action: scanLog.action, jobId: scanLog.jobId })
        .from(scanLog).where(and(eq(scanLog.clientEventId, input.clientEventId), eq(scanLog.itemId, input.itemId))).limit(1);
      const action = input.outcome === "missing" ? "mark_missing" : input.condition === "damaged" ? "mark_damaged" : "check_in";
      if (completed) {
        if (completed.action !== action) throw new GearOperationError("This scan event was already used for a different action.", 409, "event_reused");
        return { jobId: completed.jobId, itemId: input.itemId, outcome: input.outcome, replayed: true };
      }
      throw new GearOperationError("This item is not out on an open job.", 409, "item_not_out");
    }

    // Serialize check-ins for one job so the final outstanding-item count sees
    // earlier concurrent returns after they commit.
    const [parentJob] = await tx.select({ id: jobs.id }).from(jobs)
      .where(eq(jobs.id, openItem.jobId)).limit(1).for("update");
    if (!parentJob) throw new GearOperationError("The open job could not be found.", 409, "job_not_found");

    const itemStatus = input.outcome === "missing" ? "lost" : input.condition === "damaged" ? "maintenance" : "available";
    const jobItemStatus = input.outcome === "missing" ? "missing" : "returned";
    const condition = input.outcome === "missing" ? null : input.condition ?? "ok";
    const action = input.outcome === "missing" ? "mark_missing" : input.condition === "damaged" ? "mark_damaged" : "check_in";
    const now = new Date();

    await tx.update(jobItems).set({
      status: jobItemStatus,
      returnedAt: now,
      returnedBy: input.userId,
      conditionIn: condition,
      notes: input.note?.trim() || null,
    }).where(eq(jobItems.id, openItem.id));
    await tx.update(items).set({ status: itemStatus }).where(eq(items.id, input.itemId));
    await tx.insert(scanLog).values({
      clientEventId: input.clientEventId,
      itemId: input.itemId,
      jobId: openItem.jobId,
      action,
      method: input.method,
      userId: input.userId,
      scannedAt: now,
      note: input.note?.trim() || null,
    });

    const [{ stillOut }] = await tx.select({ stillOut: sql<number>`count(*)::int` })
      .from(jobItems).where(and(eq(jobItems.jobId, openItem.jobId), eq(jobItems.status, "out")));
    if (stillOut === 0) {
      await tx.update(jobs).set({ status: "closed", closedAt: now }).where(eq(jobs.id, openItem.jobId));
    }

    return { jobId: openItem.jobId, itemId: input.itemId, outcome: input.outcome, replayed: false };
  });
}
