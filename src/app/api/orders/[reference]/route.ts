import { getToday } from "@/lib/config";
import { normalizeReference } from "@/lib/normalize";
import { notFound } from "@/server/errors";
import { errorResponse } from "@/server/http";
import { getOrderDetail } from "@/server/order-service";

export const dynamic = "force-dynamic";

/** GET /api/orders/:reference — the order plus its full history. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    const { reference } = await context.params;
    const today = getToday();
    const detail = await getOrderDetail(reference, today);
    if (!detail) {
      throw notFound(
        "ORDER_NOT_FOUND",
        `No order found with reference "${normalizeReference(reference)}".`,
      );
    }
    return Response.json({ today, ...detail });
  } catch (error) {
    return errorResponse(error);
  }
}
