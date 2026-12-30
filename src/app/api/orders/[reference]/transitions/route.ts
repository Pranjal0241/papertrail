import { getToday } from "@/lib/config";
import { errorResponse, readJsonObject } from "@/server/http";
import { transitionOrder } from "@/server/order-service";

export const dynamic = "force-dynamic";

/**
 * POST /api/orders/:reference/transitions
 * Body: { action: "advance" | "hold" | "release", actor, reason?, expectedStage? }
 *
 * Every rule is checked by the server, so calling this endpoint directly
 * cannot skip a stage, hold without a reason or move a delivered order.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    const { reference } = await context.params;
    const body = await readJsonObject(request);
    const result = await transitionOrder(reference, body, getToday());
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
