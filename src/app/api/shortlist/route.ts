import { getToday } from "@/lib/config";
import { parseShortlistLimit } from "@/lib/shortlist";
import { badRequest } from "@/server/errors";
import { errorResponse } from "@/server/http";
import { getShortlist } from "@/server/order-service";

export const dynamic = "force-dynamic";

/** GET /api/shortlist?limit=10 — Part 2: which orders to work on first. */
export async function GET(request: Request) {
  try {
    const rawLimit = new URL(request.url).searchParams.get("limit");
    const parsed = parseShortlistLimit(rawLimit);
    if (!parsed.ok) throw badRequest("INVALID_LIMIT", parsed.message);

    const today = getToday();
    const result = await getShortlist(parsed.limit, today);
    return Response.json({ today, ...result });
  } catch (error) {
    return errorResponse(error);
  }
}
