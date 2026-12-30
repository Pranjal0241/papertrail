"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ORDER_STAGES, SERVICES, STAGE_LABELS, type OrderStage } from "@/lib/config";
import { describeDueDelta, formatDate, formatDateDay } from "@/lib/format";
import { ORDER_STATUSES, STATUS_LABELS, type OrderStatus } from "@/lib/orders";
import type { OrderView } from "@/server/order-service";
import { HoldBadge, StageBadge, StatusBadge } from "./badges";
import { OrderActions } from "./order-actions";

const SUMMARY_STYLES: Record<OrderStatus, string> = {
  LATE: "border-[#e6b9b0] bg-stamp-soft text-stamp",
  AT_RISK: "border-[#ecd2a0] bg-amber-soft text-amber-deep",
  ON_TRACK: "border-[#b7d8cf] bg-brand-soft text-brand-deep",
  DELIVERED: "border-line bg-paper-deep text-ink-soft",
};

const HOLD_CHIP_STYLE = "border-[#d3c9ec] bg-hold-soft text-hold-deep";
const ACTIVE_CHIP_STYLE = "border-ink bg-ink text-card";

function isStageFilter(value: string | null): value is OrderStage | "ALL" {
  return value === "ALL" || (value !== null && (ORDER_STAGES as readonly string[]).includes(value));
}

function isStatusFilter(value: string | null): value is OrderStatus | "ALL" {
  return value === "ALL" || (value !== null && (ORDER_STATUSES as readonly string[]).includes(value));
}

function deltaClass(order: OrderView): string {
  if (order.status === "LATE") return "text-stamp";
  if (order.status === "AT_RISK") return "text-amber-deep";
  return "text-ink-soft";
}

export function OrdersView({ orders }: { orders: OrderView[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const stageFilter: OrderStage | "ALL" = isStageFilter(searchParams.get("stage"))
    ? (searchParams.get("stage") as OrderStage | "ALL")
    : "ALL";
  const statusFilter: OrderStatus | "ALL" = isStatusFilter(searchParams.get("status"))
    ? (searchParams.get("status") as OrderStatus | "ALL")
    : "ALL";

  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  function setFilter(key: "stage" | "status", value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === "ALL") params.delete(key);
    else params.set(key, value);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function clearFilters() {
    router.replace(pathname, { scroll: false });
  }

  const counts = useMemo(() => {
    const byStatus: Record<OrderStatus, number> = {
      LATE: 0,
      AT_RISK: 0,
      ON_TRACK: 0,
      DELIVERED: 0,
    };
    let onHold = 0;
    for (const order of orders) {
      byStatus[order.status] += 1;
      if (order.stage === "ON_HOLD") onHold += 1;
    }
    return { total: orders.length, byStatus, onHold };
  }, [orders]);

  const filtered = useMemo(
    () =>
      orders.filter(
        (order) =>
          (stageFilter === "ALL" || order.stage === stageFilter) &&
          (statusFilter === "ALL" || order.status === statusFilter),
      ),
    [orders, stageFilter, statusFilter],
  );

  const filtersActive = stageFilter !== "ALL" || statusFilter !== "ALL";

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-card shadow-[0_1px_2px_rgba(31,28,24,0.04)]">
      {/* Status summary doubles as the status filter. */}
      <div className="space-y-3 border-b border-line px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
            Status
          </span>
          <button
            type="button"
            aria-pressed={statusFilter === "ALL"}
            onClick={() => setFilter("status", "ALL")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              statusFilter === "ALL" ? ACTIVE_CHIP_STYLE : "border-line bg-card text-ink-soft hover:border-ink-faint hover:text-ink"
            }`}
          >
            All <span className="font-mono">{counts.total}</span>
          </button>
          {ORDER_STATUSES.map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter("status", active ? "ALL" : status)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active ? ACTIVE_CHIP_STYLE : SUMMARY_STYLES[status]
                }`}
              >
                {STATUS_LABELS[status]} <span className="font-mono">{counts.byStatus[status]}</span>
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={stageFilter === "ON_HOLD"}
            onClick={() => setFilter("stage", stageFilter === "ON_HOLD" ? "ALL" : "ON_HOLD")}
            title="On hold is a state an order can be in at any stage, not a Late/At risk flag. Click to show only on-hold orders."
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              stageFilter === "ON_HOLD" ? ACTIVE_CHIP_STYLE : HOLD_CHIP_STYLE
            }`}
          >
            On hold <span className="font-mono">{counts.onHold}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by stage">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
            Stage
          </span>
          {(["ALL", ...ORDER_STAGES] as const).map((stage) => {
            const active = stageFilter === stage;
            return (
              <button
                key={stage}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter("stage", active ? "ALL" : stage)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-brand bg-brand text-card"
                    : "border-line bg-card text-ink-soft hover:border-ink-faint hover:text-ink"
                }`}
              >
                {stage === "ALL" ? "All stages" : STAGE_LABELS[stage]}
              </button>
            );
          })}
        </div>

        {filtersActive && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-soft">
            <p role="status">
              Showing {filtered.length} of {orders.length} orders
              {stageFilter !== "ALL" ? ` · stage: ${STAGE_LABELS[stageFilter]}` : ""}
              {statusFilter !== "ALL" ? ` · status: ${STATUS_LABELS[statusFilter]}` : ""}
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="font-semibold text-brand underline underline-offset-2 hover:text-brand-deep"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 border-b border-[#b7d8cf] bg-brand-soft px-4 py-2.5 text-sm font-medium text-brand-deep sm:px-5"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="shrink-0 text-xs font-semibold underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="px-5 py-14 text-center">
          <p className="font-display text-xl font-semibold text-ink">No orders match these filters</p>
          <p className="mt-1 text-sm text-ink-soft">Try a different stage or status.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 rounded-md bg-brand px-3.5 py-2 text-sm font-medium text-card transition-colors hover:bg-brand-deep"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-[0.12em] text-ink-faint">
                <th scope="col" className="px-4 py-2.5 font-semibold sm:px-5">
                  Order
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Stage
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Due
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Status
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold sm:px-5">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {filtered.map((order) => {
                const delta = describeDueDelta(order.workingDaysToDue, order.status);
                return (
                  <tr key={order.reference} className="align-top transition-colors hover:bg-paper/50">
                    <td className="px-4 py-3.5 sm:px-5">
                      <Link
                        href={`/orders/${order.reference}`}
                        className="font-mono text-sm font-semibold text-brand-deep underline decoration-brand/30 underline-offset-4 hover:decoration-brand"
                      >
                        {order.reference}
                      </Link>
                      <p className="mt-0.5 text-sm font-semibold text-ink">{order.customerName}</p>
                      <p className="text-xs text-ink-faint">{order.email}</p>
                      <p className="mt-1 text-xs text-ink-soft">{SERVICES[order.service].label}</p>
                      {order.duplicateOf.length > 0 && (
                        <p
                          className="mt-1.5 inline-block rounded border border-[#ecd2a0] bg-amber-soft px-1.5 py-0.5 text-[11px] font-medium text-amber-deep"
                          title="Same customer, service, received date and needed-by date. Kept as a separate order; check with the customer before merging."
                        >
                          Possible duplicate of{" "}
                          <span className="whitespace-nowrap">{order.duplicateOf.join(", ")}</span>
                        </p>
                      )}
                    </td>

                    <td className="px-3 py-3.5">
                      {order.stage === "ON_HOLD" ? <HoldBadge /> : <StageBadge stage={order.stage} />}
                      {order.stage === "ON_HOLD" ? (
                        <>
                          <p className="mt-1 max-w-[190px] text-xs text-ink-soft">
                            Left from {order.heldFrom ? STAGE_LABELS[order.heldFrom] : "unknown stage"} on{" "}
                            {formatDateDay(order.stageSince)}
                          </p>
                          {order.holdReason && (
                            <p className="mt-0.5 max-w-[200px] text-xs italic text-ink-faint">
                              “{order.holdReason}”
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="mt-1 text-xs text-ink-faint">
                          Since {formatDateDay(order.stageSince)}
                        </p>
                      )}
                    </td>

                    <td className="px-3 py-3.5">
                      <p className="whitespace-nowrap font-medium text-ink">{formatDate(order.dueDate)}</p>
                      {delta && (
                        <p className={`mt-0.5 text-xs font-medium ${deltaClass(order)}`}>{delta}</p>
                      )}
                      {order.status === "DELIVERED" && (
                        <p className="mt-0.5 text-xs text-ink-faint">
                          Delivered {formatDateDay(order.stageSince)}
                        </p>
                      )}
                      {order.neededBy && (
                        <p className="mt-1 text-xs text-ink-faint">
                          Customer needs {formatDateDay(order.neededBy)}
                          {order.neededByEarlierThanDue && (
                            <span className="font-medium text-amber-deep"> · before target</span>
                          )}
                        </p>
                      )}
                    </td>

                    <td className="px-3 py-3.5">
                      <StatusBadge status={order.status} />
                    </td>

                    <td className="px-4 py-3.5 sm:px-5">
                      <div className="flex flex-col items-start gap-1.5">
                        <OrderActions order={order} onDone={setNotice} />
                        <Link
                          href={`/orders/${order.reference}`}
                          className="text-xs font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline"
                        >
                          Open order &amp; history →
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
