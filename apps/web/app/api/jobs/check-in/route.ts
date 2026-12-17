import { GearOperationError, checkInItem } from "@/lib/gear-operations";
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
  if (!body || typeof body !== "object") return Response.json({ error: "Enter check-in details." }, { status: 400 });

  const fields = body as Record<string, unknown>;
  const outcome = fields.outcome ?? "returned";
  const condition = fields.condition ?? "ok";
  const method = fields.method ?? "manual";
  const note = typeof fields.note === "string" ? fields.note.trim() : null;
  if (!uuidPattern.test(String(fields.clientEventId)) || !uuidPattern.test(String(fields.itemId)) ||
      (outcome !== "returned" && outcome !== "missing") ||
      (condition !== "ok" && condition !== "damaged") ||
      !methods.includes(method as typeof methods[number]) ||
      (outcome === "missing" && !note) || (condition === "damaged" && !note) ||
      (note?.length ?? 0) > 2000) {
    return Response.json({ error: "Enter a valid item, event, outcome and scan method. Missing and damaged items need a note." }, { status: 400 });
  }

  try {
    const result = await checkInItem({
      clientEventId: fields.clientEventId as string,
      itemId: fields.itemId as string,
      userId: access.user.id,
      method: method as typeof methods[number],
      outcome,
      condition: outcome === "returned" ? condition : undefined,
      note,
    });
    return Response.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof GearOperationError) {
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return Response.json({ error: "Could not check in this item. Try again." }, { status: 500 });
  }
}
