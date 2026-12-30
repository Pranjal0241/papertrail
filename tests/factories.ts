import type { OrderRecord } from "@/lib/orders";

/** A valid order with sensible defaults; override only what the test is about. */
export function makeOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    reference: "PT-TEST",
    customerName: "Test Customer",
    email: "test@example.com",
    service: "POLICE_CERT",
    receivedOn: "2027-01-04",
    stage: "RECEIVED",
    stageSince: "2027-01-04",
    neededBy: null,
    heldFrom: null,
    holdReason: null,
    ...overrides,
  };
}
