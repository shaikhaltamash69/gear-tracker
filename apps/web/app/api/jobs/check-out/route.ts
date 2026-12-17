import { GearOperationError, checkOutItems } from "@/lib/gear-operations";
import { requireApiAccess } from "@/lib/auth/require-api-access";

export const runtime = "nodejs";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const methods = ["qr", "nfc", "barcode", "manual"] as const;

export async function POST(request: Request) {
  const access = await requireApiAccess();
  if (!access.ok) return access.response;

  let body: unknown;
  try { body = await request.json(); } catch {
    return Response.json({ error: "Send a valid JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object") return Response.json({ error: "Enter checkout details." }, { status: 400 });

  const fields = body as Record<string, unknown>;
  const itemIds = Array.isArray(fields.itemIds) ? fields.itemIds : [];
  const clientEventId = fields.clientEventId;
  const clientId = fields.clientId;
  const shootName = fields.shootName;
  const collectedByName = fields.collectedByName;
  const collectedByPhone = fields.collectedByPhone;
  const dueAt = typeof fields.dueAt === "string" ? new Date(fields.dueAt) : new Date(Number.NaN);
  const method = fields.method ?? "manual";

  if (!uuidPattern.test(String(clientEventId)) || !uuidPattern.test(String(clientId)) ||
      itemIds.length === 0 || itemIds.length > 500 || itemIds.some((id) => typeof id !== "string" || !uuidPattern.test(id)) ||
      new Set(itemIds).size !== itemIds.length ||
      typeof shootName !== "string" || !shootName.trim() || shootName.length > 240 ||
      typeof collectedByName !== "string" || !collectedByName.trim() || collectedByName.length > 160 ||
      typeof collectedByPhone !== "string" || !collectedByPhone.trim() || collectedByPhone.length > 80 ||
      Number.isNaN(dueAt.getTime()) || !methods.includes(method as typeof methods[number])) {
    return Response.json({ error: "Enter a client, one or more items, shoot, collector, phone, due date and scan method." }, { status: 400 });
  }

  try {
    const result = await checkOutItems({
      clientEventId: clientEventId as string,
      itemIds: itemIds as string[],
      clientId: clientId as string,
      shootName: shootName.trim(),
      location: typeof fields.location === "string" ? fields.location.trim() || null : null,
      collectedByName: collectedByName.trim(),
      collectedByPhone: collectedByPhone.trim(),
      dueAt,
      userId: access.user.id,
      method: method as typeof methods[number],
    });
    return Response.json(result, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    if (error instanceof GearOperationError) {
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    }
    if (isUniqueViolation(error)) {
      return Response.json({ error: "An item was checked out by another request. Refresh and try again.", code: "item_already_out" }, { status: 409 });
    }
    return Response.json({ error: "Could not check out these items. Try again." }, { status: 500 });
  }
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23505";
}
