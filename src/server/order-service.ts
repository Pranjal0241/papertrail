import type { HistoryEvent, Order, PrismaClient } from "@prisma/client";
import { getToday, ON_HOLD, type OrderStage, type ServiceCode, type Stage } from "@/lib/config";
import { buildCustomerView, type CustomerOrderView } from "@/lib/customer";
import { normalizeEmail, normalizeReference } from "@/lib/normalize";
import {
  allowedActions,
  applyTransition,
  dueDateFor,
  duplicateRefsByReference,
  nextStageOf,
  statusOf,
  workingDaysToDue,
  type HistoryRecord,
  type OrderAction,
  type OrderRecord,
  type OrderStatus,
  type RawTransitionCommand,
} from "@/lib/orders";
import { buildShortlist, type ShortlistResult } from "@/lib/shortlist";
import { prisma } from "./db";
import { badRequest, conflict, notFound } from "./errors";

// ---------------------------------------------------------------------------
// Ops view model
// ---------------------------------------------------------------------------

export interface OrderView extends OrderRecord {
  dueDate: string;
  status: OrderStatus;
  /** Working days until the due date; negative means the order is late. */
  workingDaysToDue: number;
  /** The customer's needed-by date is valid and earlier than the service target. */
  neededByEarlierThanDue: boolean;
  nextStage: Stage | null;
  actions: OrderAction[];
  /** References of other orders that look like duplicates of this one. */
  duplicateOf: string[];
}

function toOrderRecord(row: Order): OrderRecord {
  return {
    reference: row.reference,
    customerName: row.customerName,
    email: row.email,
    service: row.service as ServiceCode,
    receivedOn: row.receivedOn,
    stage: row.stage as OrderStage,
    stageSince: row.stageSince,
    neededBy: row.neededBy,
    heldFrom: row.heldFrom as Stage | null,
    holdReason: row.holdReason,
  };
}

function toHistoryRecord(row: HistoryEvent): HistoryRecord {
  return {
    id: row.id,
    type: row.type as HistoryRecord["type"],
    fromStage: row.fromStage as OrderStage | null,
    toStage: row.toStage as OrderStage | null,
    reason: row.reason,
    actor: row.actor,
    note: row.note,
    occurredOn: row.occurredOn,
  };
}

/** Pure: add computed fields (due date, status, actions, duplicates) to raw orders. */
export function buildOrderViews(orders: OrderRecord[], today: string): OrderView[] {
  const duplicates = duplicateRefsByReference(orders);
  return orders.map((order) => {
    const dueDate = dueDateFor(order);
    return {
      ...order,
      dueDate,
      status: statusOf(order, today),
      workingDaysToDue: workingDaysToDue(order, today),
      neededByEarlierThanDue:
        order.neededBy !== null && order.neededBy >= order.receivedOn && order.neededBy < dueDate,
      nextStage: nextStageOf(order.stage),
      actions: allowedActions(order),
      duplicateOf: duplicates.get(order.reference) ?? [],
    };
  });
}

const STATUS_SORT_ORDER: Record<OrderStatus, number> = {
  LATE: 0,
  AT_RISK: 1,
  ON_TRACK: 2,
  DELIVERED: 3,
};

/** Most urgent first: Late, At risk, On track, then Delivered. */
export function sortOrderViews(views: OrderView[]): OrderView[] {
  return [...views].sort((a, b) => {
    const byStatus = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
    if (byStatus !== 0) return byStatus;

    if (a.status === "DELIVERED") {
      if (a.stageSince !== b.stageSince) return a.stageSince < b.stageSince ? 1 : -1;
      return a.reference.localeCompare(b.reference);
    }

    if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    return a.reference.localeCompare(b.reference);
  });
}

// ---------------------------------------------------------------------------
// Queries and commands
// ---------------------------------------------------------------------------

export interface OrderFilters {
  stage?: OrderStage;
  status?: OrderStatus;
}

export async function listOrders(
  filters: OrderFilters = {},
  today: string = getToday(),
  db: PrismaClient = prisma,
): Promise<OrderView[]> {
  const rows = await db.order.findMany();
  let views = sortOrderViews(buildOrderViews(rows.map(toOrderRecord), today));

  if (filters.stage) views = views.filter((view) => view.stage === filters.stage);
  if (filters.status) views = views.filter((view) => view.status === filters.status);
  return views;
}

export interface OrderDetail {
  order: OrderView;
  history: HistoryRecord[];
}

export async function getOrderDetail(
  referenceRaw: string,
  today: string = getToday(),
  db: PrismaClient = prisma,
): Promise<OrderDetail | null> {
  const reference = normalizeReference(referenceRaw);

  // Load all orders so duplicate hints are correct even on the detail page.
  const rows = await db.order.findMany();
  const order = buildOrderViews(rows.map(toOrderRecord), today).find(
    (view) => view.reference === reference,
  );
  if (!order) return null;

  const history = await db.historyEvent.findMany({
    where: { order: { reference } },
    orderBy: { id: "asc" },
  });

  return { order, history: history.map(toHistoryRecord) };
}

export interface TransitionSuccess {
  order: OrderView;
  event: HistoryRecord;
}

/**
 * Validate and apply a transition atomically. Every rule lives in
 * applyTransition(); this function only loads, persists and maps errors.
 */
export async function transitionOrder(
  referenceRaw: string,
  command: RawTransitionCommand,
  today: string = getToday(),
  db: PrismaClient = prisma,
): Promise<TransitionSuccess> {
  const reference = normalizeReference(referenceRaw);

  return db.$transaction(async (tx) => {
    const row = await tx.order.findUnique({ where: { reference } });
    if (!row) {
      throw notFound("ORDER_NOT_FOUND", `No order found with reference "${reference}".`);
    }

    const outcome = applyTransition(toOrderRecord(row), command, today);
    if (!outcome.ok) {
      throw outcome.kind === "CONFLICT"
        ? conflict(outcome.code, outcome.message)
        : badRequest(outcome.code, outcome.message);
    }

    const updated = outcome.order;
    await tx.order.update({
      where: { id: row.id },
      data: {
        stage: updated.stage,
        stageSince: updated.stageSince,
        heldFrom: updated.heldFrom,
        holdReason: updated.holdReason,
      },
    });

    const eventRow = await tx.historyEvent.create({
      data: { orderId: row.id, ...outcome.event },
    });

    const allRows = await tx.order.findMany();
    const view = buildOrderViews(allRows.map(toOrderRecord), today).find(
      (candidate) => candidate.reference === reference,
    );
    if (!view) throw new Error(`Order ${reference} disappeared during its update.`);

    return { order: view, event: toHistoryRecord(eventRow) };
  });
}

/**
 * Customer status lookup. Requires both the reference and the email on file;
 * returns null for any mismatch so the caller can give one generic answer.
 */
export async function lookupCustomerOrder(
  referenceRaw: string,
  emailRaw: string,
  today: string = getToday(),
  db: PrismaClient = prisma,
): Promise<CustomerOrderView | null> {
  const reference = normalizeReference(referenceRaw);
  const email = normalizeEmail(emailRaw);
  if (!reference || !email) return null;

  const row = await db.order.findUnique({
    where: { reference },
    include: { history: { orderBy: { id: "asc" } } },
  });
  if (!row || row.email !== email) return null;

  const history = row.history.map((event) => ({
    type: event.type as HistoryRecord["type"],
    toStage: event.toStage as OrderStage | null,
    occurredOn: event.occurredOn,
  }));

  return buildCustomerView(toOrderRecord(row), history, today);
}

export async function getShortlist(
  limit: number,
  today: string = getToday(),
  db: PrismaClient = prisma,
): Promise<ShortlistResult> {
  const rows = await db.order.findMany();
  return buildShortlist(rows.map(toOrderRecord), today, limit);
}
