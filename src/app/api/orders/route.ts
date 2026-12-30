import { getToday, isOrderStage, type OrderStage } from "@/lib/config";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/orders";
import { badRequest } from "@/server/errors";
import { errorResponse } from "@/server/http";
import { listOrders } from "@/server/order-service";

export const dynamic = "force-dynamic";

/** GET /api/orders?stage=ON_HOLD&status=LATE */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const stage = params.get("stage") || undefined;
    const status = params.get("status") || undefined;

    if (stage !== undefined && !isOrderStage(stage)) {
      throw badRequest("INVALID_STAGE", `Unknown stage "${stage}".`);
    }
    if (status !== undefined && !(ORDER_STATUSES as readonly string[]).includes(status)) {
      throw badRequest("INVALID_STATUS", `Unknown status "${status}".`);
    }

    const today = getToday();
    const orders = await listOrders(
      { stage: stage as OrderStage | undefined, status: status as OrderStatus | undefined },
      today,
    );
    return Response.json({ today, orders });
  } catch (error) {
    return errorResponse(error);
  }
}
