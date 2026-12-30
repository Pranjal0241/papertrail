import type { PrismaClient } from "@prisma/client";
import { ON_HOLD, STAGE_LABELS } from "@/lib/config";
import { normalizeImportedOrders } from "@/lib/import-orders";

export interface SeedSummary {
  orders: number;
  notes: { reference: string; notes: string[] }[];
}

function importNote(
  order: { stage: string; stageSince: string; heldFrom: string | null },
  notes: string[],
): string {
  const state =
    order.stage === ON_HOLD
      ? `On hold since ${order.stageSince}, left from ${STAGE_LABELS[order.heldFrom as keyof typeof STAGE_LABELS]}.`
      : `Current stage: ${STAGE_LABELS[order.stage as keyof typeof STAGE_LABELS]} since ${order.stageSince}.`;
  return [state, ...notes].join(" ");
}

/**
 * Replace the contents of the database with the sample orders.
 * Runs in one transaction so a bad row never leaves a half-seeded database.
 */
export async function seedOrders(db: PrismaClient, rawOrders: unknown): Promise<SeedSummary> {
  const imported = normalizeImportedOrders(rawOrders);

  // Batch form of $transaction: one atomic transaction, and no 5-second
  // interactive-transaction timeout, which a network database (Turso) can hit.
  await db.$transaction([
    db.historyEvent.deleteMany(),
    db.order.deleteMany(),
    ...imported.map(({ order, notes }) =>
      db.order.create({
        data: {
          ...order,
          history: {
            create: {
              type: "IMPORTED",
              fromStage: null,
              toStage: order.stage === ON_HOLD ? order.heldFrom : order.stage,
              reason: null,
              actor: "System (import)",
              note: importNote(order, notes),
              occurredOn: order.receivedOn,
            },
          },
        },
      }),
    ),
  ]);

  return {
    orders: imported.length,
    notes: imported
      .filter((entry) => entry.notes.length > 0)
      .map((entry) => ({ reference: entry.order.reference, notes: entry.notes })),
  };
}
