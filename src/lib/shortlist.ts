import { workingDaysBetween } from "./calendar";
import { ON_HOLD, STAGE_LABELS } from "./config";
import { formatDateDay, workingDaysPhrase } from "./format";
import {
  dueDateFor,
  duplicateRefsByReference,
  nextStageOf,
  statusOf,
  workingDaysToDue,
  type OrderRecord,
  type OrderStatus,
} from "./orders";

/**
 * Part 2: "I start at 9 am with 40 open orders and time to work on 10.
 * Which 10 should I pick?"
 *
 * The rule, in plain words:
 *  1. Every open order gets a planning deadline: the earlier of its service
 *     due date and the date the customer says they need it.
 *  2. Earliest planning deadline first.
 *  3. Ties: the order that has been sitting in its current stage longest.
 *  4. On-hold orders go last — they can't move until the hold is lifted, so
 *     they only fill spare capacity.
 */

export const DEFAULT_SHORTLIST_LIMIT = 10;
export const MAX_SHORTLIST_LIMIT = 50;

export function parseShortlistLimit(
  raw: string | null | undefined,
): { ok: true; limit: number } | { ok: false; message: string } {
  const message = `Capacity must be a whole number between 1 and ${MAX_SHORTLIST_LIMIT}.`;
  if (raw === null || raw === undefined || raw.trim() === "") {
    return { ok: true, limit: DEFAULT_SHORTLIST_LIMIT };
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false, message };
  const limit = Number(trimmed);
  if (limit < 1 || limit > MAX_SHORTLIST_LIMIT) return { ok: false, message };
  return { ok: true, limit };
}

export type DeadlineSource = "DUE" | "NEEDED_BY";

export interface RankedOrder {
  order: OrderRecord;
  dueDate: string;
  status: OrderStatus;
  /** Earlier of the service due date and a usable customer needed-by date. */
  planningDeadline: string;
  deadlineSource: DeadlineSource;
  /** Relative to today; negative means late. */
  workingDaysToDue: number;
  workingDaysToPlanningDeadline: number;
  /** True while the order is on hold (can't advance until released). */
  blocked: boolean;
  /** Other orders with the same customer, service and dates. */
  duplicateOf: string[];
  previousStage: string | null;
}

export interface ShortlistPick extends RankedOrder {
  rank: number;
}

export interface ShortlistResult {
  picks: ShortlistPick[];
  notPicked: RankedOrder[];
  counts: {
    open: number;
    workable: number;
    blocked: number;
    delivered: number;
  };
}

function planningDeadlineFor(order: OrderRecord): { deadline: string; source: DeadlineSource } {
  const dueDate = dueDateFor(order);
  // Ignore a needed-by date that is missing or nonsensical (before the order existed).
  const neededBy =
    order.neededBy && order.neededBy >= order.receivedOn ? order.neededBy : null;

  if (neededBy && neededBy < dueDate) {
    return { deadline: neededBy, source: "NEEDED_BY" };
  }
  return { deadline: dueDate, source: "DUE" };
}

/** All open orders (not Delivered) in the order they should be worked on. */
export function rankOpenOrders(orders: OrderRecord[], today: string): RankedOrder[] {
  const duplicates = duplicateRefsByReference(orders);

  return orders
    .filter((order) => order.stage !== "DELIVERED")
    .map((order) => {
      const { deadline, source } = planningDeadlineFor(order);
      return {
        order,
        dueDate: dueDateFor(order),
        status: statusOf(order, today),
        planningDeadline: deadline,
        deadlineSource: source,
        workingDaysToDue: workingDaysToDue(order, today),
        workingDaysToPlanningDeadline: workingDaysBetween(today, deadline),
        blocked: order.stage === ON_HOLD,
        duplicateOf: duplicates.get(order.reference) ?? [],
        previousStage: order.heldFrom ? STAGE_LABELS[order.heldFrom] : null,
      };
    })
    .sort((a, b) => {
      if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
      if (a.planningDeadline !== b.planningDeadline) {
        return a.planningDeadline < b.planningDeadline ? -1 : 1;
      }
      if (a.order.stageSince !== b.order.stageSince) {
        return a.order.stageSince < b.order.stageSince ? -1 : 1;
      }
      return a.order.reference.localeCompare(b.order.reference);
    });
}

export function buildShortlist(orders: OrderRecord[], today: string, limit: number): ShortlistResult {
  const ranked = rankOpenOrders(orders, today);
  return {
    picks: ranked.slice(0, limit).map((entry, index) => ({ ...entry, rank: index + 1 })),
    notPicked: ranked.slice(limit),
    counts: {
      open: ranked.length,
      workable: ranked.filter((entry) => !entry.blocked).length,
      blocked: ranked.filter((entry) => entry.blocked).length,
      delivered: orders.length - ranked.length,
    },
  };
}

/** Short label for why an order is urgent, e.g. "2 working days late". */
export function describeUrgency(entry: Pick<RankedOrder, "workingDaysToDue" | "status">): string {
  const days = entry.workingDaysToDue;
  if (entry.status === "DELIVERED") return "Delivered";
  if (days < 0) return `${workingDaysPhrase(days)} late`;
  if (days === 0) return "Due today";
  return `Due in ${workingDaysPhrase(days)}`;
}

/**
 * Full sentence explaining why an order is ranked where it is.
 * Used on the Today's list page and in tests so the reason and the ranking
 * can never drift apart.
 */
export function describePickReason(entry: RankedOrder): string {
  const sentences: string[] = [];

  if (entry.blocked) {
    sentences.push(
      `On hold${entry.previousStage ? ` (left from ${entry.previousStage})` : ""} — it can't move until it's taken off hold.`,
    );
  }

  const target = formatDateDay(entry.dueDate);
  if (entry.workingDaysToDue < 0) {
    sentences.push(`${workingDaysPhrase(entry.workingDaysToDue)} late against a target of ${target}.`);
  } else if (entry.workingDaysToDue === 0) {
    sentences.push(`Due today (target ${target}).`);
  } else {
    sentences.push(`Due in ${workingDaysPhrase(entry.workingDaysToDue)} (target ${target}).`);
  }

  if (entry.deadlineSource === "NEEDED_BY") {
    const needed = formatDateDay(entry.planningDeadline);
    if (entry.workingDaysToPlanningDeadline < 0) {
      sentences.push(
        `The customer needed it ${workingDaysPhrase(entry.workingDaysToPlanningDeadline)} ago (${needed}).`,
      );
    } else if (entry.workingDaysToPlanningDeadline === 0) {
      sentences.push(`The customer needs it today (${needed}), earlier than the service target.`);
    } else {
      sentences.push(`The customer needs it ${needed}, earlier than the service target.`);
    }
  }

  if (entry.duplicateOf.length > 0) {
    sentences.push(`Possible duplicate of ${entry.duplicateOf.join(", ")}.`);
  }

  return sentences.join(" ");
}

/** What the operations lead would actually do next for this order. */
export function nextStepLabel(entry: Pick<RankedOrder, "blocked" | "order">): string {
  if (entry.blocked) {
    const from = entry.order.heldFrom ? STAGE_LABELS[entry.order.heldFrom] : null;
    return from ? `Take off hold, back to ${from}` : "Take off hold back to its previous stage";
  }
  const next = nextStageOf(entry.order.stage);
  return next ? `Move to ${STAGE_LABELS[next]}` : "No further step";
}
