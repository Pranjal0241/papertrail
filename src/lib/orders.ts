import { addWorkingDays, dueDateFrom, workingDaysBetween } from "./calendar";
import {
  ON_HOLD,
  ORDER_STAGES,
  SERVICES,
  STAGES,
  STAGE_LABELS,
  type OrderStage,
  type ServiceCode,
  type Stage,
} from "./config";

export interface OrderRecord {
  reference: string;
  customerName: string;
  email: string;
  service: ServiceCode;
  receivedOn: string;
  stage: OrderStage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: Stage | null;
  holdReason: string | null;
}

export const HISTORY_EVENT_TYPES = ["IMPORTED", "ADVANCED", "HELD", "RELEASED"] as const;
export type HistoryEventType = (typeof HISTORY_EVENT_TYPES)[number];

export interface HistoryRecord {
  id: number;
  type: HistoryEventType;
  fromStage: OrderStage | null;
  toStage: OrderStage | null;
  reason: string | null;
  actor: string;
  note: string | null;
  occurredOn: string;
}

/** A history entry that has not been saved yet. */
export interface HistoryEventDraft {
  type: Exclude<HistoryEventType, "IMPORTED">;
  fromStage: OrderStage;
  toStage: OrderStage;
  reason: string | null;
  actor: string;
  note: string | null;
  occurredOn: string;
}

// ---------------------------------------------------------------------------
// Due dates and status
// ---------------------------------------------------------------------------

export const ORDER_STATUSES = ["LATE", "AT_RISK", "ON_TRACK", "DELIVERED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  LATE: "Late",
  AT_RISK: "At risk",
  ON_TRACK: "On track",
  DELIVERED: "Delivered",
};

/** "At risk" means due today or within this many working days. */
export const AT_RISK_WINDOW_WORKING_DAYS = 2;

export function dueDateFor(order: Pick<OrderRecord, "service" | "receivedOn">): string {
  return dueDateFrom(order.receivedOn, SERVICES[order.service].targetWorkingDays);
}

/**
 * Late: due date has passed and the order isn't delivered.
 * At risk: not late, not delivered, and due today or within the next 2 working days.
 * Delivered orders are never late or at risk. Holds do not pause the target.
 */
export function statusOf(
  order: Pick<OrderRecord, "stage" | "service" | "receivedOn">,
  today: string,
): OrderStatus {
  if (order.stage === "DELIVERED") return "DELIVERED";

  const due = dueDateFor(order);
  if (today > due) return "LATE";
  if (due <= addWorkingDays(today, AT_RISK_WINDOW_WORKING_DAYS)) return "AT_RISK";
  return "ON_TRACK";
}

/**
 * Working days from today until the due date.
 * Negative means the order is that many working days late; 0 means due today.
 */
export function workingDaysToDue(
  order: Pick<OrderRecord, "service" | "receivedOn">,
  today: string,
): number {
  return workingDaysBetween(today, dueDateFor(order));
}

// ---------------------------------------------------------------------------
// Stage moves
// ---------------------------------------------------------------------------

export type OrderAction = "advance" | "hold" | "release";
export const ORDER_ACTIONS = ["advance", "hold", "release"] as const;

export const MAX_ACTOR_LENGTH = 80;
export const MAX_REASON_LENGTH = 300;

/** The only forward move an order can make: exactly one step. Null if none is possible. */
export function nextStageOf(stage: OrderStage): Stage | null {
  if (stage === ON_HOLD || stage === "DELIVERED") return null;
  return STAGES[STAGES.indexOf(stage) + 1] ?? null;
}

export function allowedActions(order: Pick<OrderRecord, "stage">): OrderAction[] {
  if (order.stage === "DELIVERED") return [];
  if (order.stage === ON_HOLD) return ["release"];
  return ["advance", "hold"];
}

/** Untrusted input; applyTransition validates every field. */
export interface RawTransitionCommand {
  action?: unknown;
  actor?: unknown;
  reason?: unknown;
  expectedStage?: unknown;
}

export interface TransitionFailure {
  ok: false;
  /** INVALID_INPUT maps to HTTP 400, CONFLICT to HTTP 409. */
  kind: "INVALID_INPUT" | "CONFLICT";
  code: string;
  message: string;
}

export type TransitionOutcome =
  | { ok: true; order: OrderRecord; event: HistoryEventDraft }
  | TransitionFailure;

function fail(kind: TransitionFailure["kind"], code: string, message: string): TransitionFailure {
  return { ok: false, kind, code, message };
}

/**
 * The single source of truth for what may happen to an order.
 *
 * Rules enforced here (so the UI, the API and the tests cannot disagree):
 *  - every change needs a non-empty actor name
 *  - an order only ever advances one step at a time
 *  - Delivered is final: no advance, no hold, no release
 *  - an order on hold must be released before it can advance
 *  - putting an order on hold needs a non-empty reason
 *  - taking an order off hold returns it to the stage it left
 *  - expectedStage (when supplied) guards against stale screens / double clicks
 */
export function applyTransition(
  order: OrderRecord,
  input: RawTransitionCommand,
  today: string,
): TransitionOutcome {
  const actor = typeof input.actor === "string" ? input.actor.trim() : "";
  if (!actor) {
    return fail("INVALID_INPUT", "ACTOR_REQUIRED", "Enter your name before making changes.");
  }
  if (actor.length > MAX_ACTOR_LENGTH) {
    return fail(
      "INVALID_INPUT",
      "ACTOR_TOO_LONG",
      `Names can be at most ${MAX_ACTOR_LENGTH} characters.`,
    );
  }

  if (input.expectedStage !== undefined && input.expectedStage !== null) {
    if (!isOrderStageValue(input.expectedStage)) {
      return fail("INVALID_INPUT", "INVALID_STAGE", "expectedStage is not a valid stage.");
    }
    if (input.expectedStage !== order.stage) {
      return fail(
        "CONFLICT",
        "STALE_ORDER",
        `This order has changed since the page loaded (it is now "${STAGE_LABELS[order.stage]}"). Check the latest stage and try again.`,
      );
    }
  }

  switch (input.action) {
    case "advance": {
      if (order.stage === "DELIVERED") {
        return fail("CONFLICT", "ALREADY_DELIVERED", "Delivered orders can't be moved.");
      }
      if (order.stage === ON_HOLD) {
        return fail(
          "CONFLICT",
          "ORDER_ON_HOLD",
          "This order is on hold. Take it off hold before moving it forward.",
        );
      }

      const next = STAGES[STAGES.indexOf(order.stage) + 1];
      return {
        ok: true,
        order: { ...order, stage: next, stageSince: today },
        event: {
          type: "ADVANCED",
          fromStage: order.stage,
          toStage: next,
          reason: null,
          actor,
          note: null,
          occurredOn: today,
        },
      };
    }

    case "hold": {
      if (order.stage === "DELIVERED") {
        return fail("CONFLICT", "ALREADY_DELIVERED", "Delivered orders can't be put on hold.");
      }
      if (order.stage === ON_HOLD) {
        return fail("CONFLICT", "ALREADY_ON_HOLD", "This order is already on hold.");
      }

      const reason = typeof input.reason === "string" ? input.reason.trim() : "";
      if (!reason) {
        return fail("INVALID_INPUT", "REASON_REQUIRED", "A reason is required to put an order on hold.");
      }
      if (reason.length > MAX_REASON_LENGTH) {
        return fail(
          "INVALID_INPUT",
          "REASON_TOO_LONG",
          `Keep the hold reason to ${MAX_REASON_LENGTH} characters or fewer.`,
        );
      }

      const leftFrom = order.stage;
      return {
        ok: true,
        order: {
          ...order,
          stage: ON_HOLD,
          stageSince: today,
          heldFrom: leftFrom,
          holdReason: reason,
        },
        event: {
          type: "HELD",
          fromStage: leftFrom,
          toStage: ON_HOLD,
          reason,
          actor,
          note: null,
          occurredOn: today,
        },
      };
    }

    case "release": {
      if (order.stage !== ON_HOLD) {
        return fail("CONFLICT", "NOT_ON_HOLD", "This order isn't on hold.");
      }
      const returnTo = order.heldFrom;
      if (!returnTo || returnTo === "DELIVERED" || !STAGES.includes(returnTo)) {
        return fail(
          "CONFLICT",
          "MISSING_HELD_FROM",
          "This order is on hold but doesn't record a stage to return to. Fix its data first.",
        );
      }

      return {
        ok: true,
        order: { ...order, stage: returnTo, stageSince: today, heldFrom: null, holdReason: null },
        event: {
          type: "RELEASED",
          fromStage: ON_HOLD,
          toStage: returnTo,
          reason: null,
          actor,
          note: null,
          occurredOn: today,
        },
      };
    }

    default:
      return fail("INVALID_INPUT", "UNKNOWN_ACTION", "Unknown action. Use advance, hold or release.");
  }
}

function isOrderStageValue(value: unknown): value is OrderStage {
  return typeof value === "string" && (ORDER_STAGES as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Presentation helpers shared by the ops pages
// ---------------------------------------------------------------------------

/** Plain-English summary of a history entry for the ops timeline. */
export function describeHistoryEvent(
  event: Pick<HistoryRecord, "type" | "fromStage" | "toStage" | "reason" | "note">,
): { title: string; detail: string | null } {
  const label = (stage: OrderStage | null) => (stage ? STAGE_LABELS[stage] : "unknown stage");
  switch (event.type) {
    case "IMPORTED":
      return { title: "Imported from orders.json", detail: event.note };
    case "ADVANCED":
      return { title: `Moved to ${label(event.toStage)}`, detail: `From ${label(event.fromStage)}` };
    case "HELD":
      return { title: `Put on hold from ${label(event.fromStage)}`, detail: event.reason ? `Reason: ${event.reason}` : null };
    case "RELEASED":
      return { title: `Taken off hold, back to ${label(event.toStage)}`, detail: null };
  }
}

/**
 * Orders that look like duplicates: same customer email, service, received
 * date and needed-by date. They are flagged, never merged or dropped.
 */
export function duplicateRefsByReference(orders: OrderRecord[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const order of orders) {
    const key = [order.email, order.service, order.receivedOn, order.neededBy ?? ""].join("|");
    const group = groups.get(key) ?? [];
    group.push(order.reference);
    groups.set(key, group);
  }

  const result = new Map<string, string[]>();
  for (const refs of groups.values()) {
    if (refs.length < 2) continue;
    for (const ref of refs) {
      result.set(
        ref,
        refs.filter((other) => other !== ref).sort(),
      );
    }
  }
  return result;
}
