import { z } from "zod";
import {
  ON_HOLD,
  ORDER_STAGES,
  SERVICE_CODES,
  STAGES,
  type OrderStage,
  type Stage,
} from "./config";
import { isIsoDate } from "./dates";
import { normalizeEmail, normalizeReference } from "./normalize";
import type { OrderRecord } from "./orders";

/**
 * Turns the raw orders.json rows into clean order records and records every
 * judgement call it had to make, so the import is visible in each order's history.
 */

const isoDate = z.string().refine(isIsoDate, "Expected a date in YYYY-MM-DD format");

const rawOrderSchema = z.object({
  reference: z.string().min(1, "reference is required"),
  customerName: z.string().min(1, "customerName is required"),
  email: z.string().min(3, "email is required"),
  service: z.enum(SERVICE_CODES),
  receivedOn: isoDate,
  stage: z.enum(ORDER_STAGES),
  stageSince: isoDate,
  neededBy: isoDate.nullable(),
  heldFrom: z.enum(STAGES).nullable(),
  holdReason: z.string().nullable(),
});

/** Used when an order arrived on hold without a reason (PT-1009 in the sample data). */
export const MISSING_HOLD_REASON_PLACEHOLDER = "No reason recorded at import";

export interface ImportedOrder {
  order: OrderRecord;
  /** Data-quality notes added to the order's import history entry. */
  notes: string[];
}

export function normalizeImportedOrder(raw: unknown, index: number): ImportedOrder {
  const parsed = rawOrderSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue.path.length ? issue.path.join(".") : "entry";
    throw new Error(`orders.json entry #${index + 1} is invalid (${where}: ${issue.message})`);
  }
  const input = parsed.data;
  const notes: string[] = [];

  const reference = normalizeReference(input.reference);
  const email = normalizeEmail(input.email);
  const customerName = input.customerName.replace(/\s+/g, " ").trim();

  if (email !== input.email) notes.push(`Email tidied on import (was "${input.email}").`);
  if (customerName !== input.customerName) notes.push("Extra spaces in customer name removed.");

  const stage: OrderStage = input.stage;
  let heldFrom: Stage | null = input.heldFrom;
  let holdReason = input.holdReason?.trim() ? input.holdReason.trim() : null;

  if (stage === ON_HOLD) {
    if (!heldFrom) {
      throw new Error(`${reference}: on hold but heldFrom is missing, so it could never be released.`);
    }
    if (!holdReason) {
      holdReason = MISSING_HOLD_REASON_PLACEHOLDER;
      notes.push("No hold reason in the source data; placeholder reason stored.");
    }
  } else {
    if (heldFrom || holdReason) {
      notes.push("Hold details in the source data were cleared because the order is not on hold.");
    }
    heldFrom = null;
    holdReason = null;
  }

  return {
    order: {
      reference,
      customerName,
      email,
      service: input.service,
      receivedOn: input.receivedOn,
      stage,
      stageSince: input.stageSince,
      neededBy: input.neededBy,
      heldFrom,
      holdReason,
    },
    notes,
  };
}

export function normalizeImportedOrders(rawOrders: unknown): ImportedOrder[] {
  if (!Array.isArray(rawOrders)) {
    throw new Error("orders.json must contain an array of orders.");
  }

  const imported = rawOrders.map((raw, index) => normalizeImportedOrder(raw, index));
  const seen = new Set<string>();
  for (const { order } of imported) {
    if (seen.has(order.reference)) {
      throw new Error(`Duplicate reference "${order.reference}" in orders.json.`);
    }
    seen.add(order.reference);
  }
  return imported;
}
