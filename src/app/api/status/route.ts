import { getToday } from "@/lib/config";
import { badRequest, notFound } from "@/server/errors";
import { errorResponse, readJsonObject } from "@/server/http";
import { lookupCustomerOrder } from "@/server/order-service";

export const dynamic = "force-dynamic";

const NOT_FOUND_MESSAGE =
  "We couldn't find an order with those details. Check the reference and email and try again.";

/**
 * POST /api/status
 * Body: { reference, email }
 *
 * Returns only the customer-safe view. A wrong reference and a wrong email
 * get the same answer, so the endpoint can't be used to discover orders.
 */
export async function POST(request: Request) {
  try {
    const body = await readJsonObject(request);
    const reference = typeof body.reference === "string" ? body.reference : "";
    const email = typeof body.email === "string" ? body.email : "";

    if (!reference.trim() || !email.trim()) {
      throw badRequest("MISSING_DETAILS", "Enter both your order reference and email address.");
    }

    const order = await lookupCustomerOrder(reference, email, getToday());
    if (!order) throw notFound("ORDER_NOT_FOUND", NOT_FOUND_MESSAGE);

    return Response.json({ order });
  } catch (error) {
    return errorResponse(error);
  }
}
