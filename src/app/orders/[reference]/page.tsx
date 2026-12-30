import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HoldBadge, StageBadge, StatusBadge } from "@/components/badges";
import { OrderActionsPanel } from "@/components/order-actions-panel";
import { workingDaysBetween } from "@/lib/calendar";
import { getToday, ON_HOLD, SERVICES, STAGE_LABELS } from "@/lib/config";
import { describeDueDelta, formatDate, formatDateDay } from "@/lib/format";
import { MISSING_HOLD_REASON_PLACEHOLDER } from "@/lib/import-orders";
import { describeHistoryEvent } from "@/lib/orders";
import { getOrderDetail } from "@/server/order-service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ reference: string }>;
}): Promise<Metadata> {
  const { reference } = await params;
  return { title: `${reference.trim().toUpperCase()} · PaperTrail` };
}

function deltaTextClass(status: string): string {
  if (status === "LATE") return "text-stamp";
  if (status === "AT_RISK") return "text-amber-deep";
  return "text-ink-soft";
}

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const { reference } = await params;
  const today = getToday();
  const detail = await getOrderDetail(reference, today);
  if (!detail) notFound();

  const { order, history } = detail;
  const delta = describeDueDelta(order.workingDaysToDue, order.status);
  const service = SERVICES[order.service];

  let neededByNote: string;
  if (order.neededBy === null) {
    neededByNote = "";
  } else if (order.neededByEarlierThanDue) {
    const gap = workingDaysBetween(order.neededBy, order.dueDate);
    neededByNote = `Customer needs it ${gap} working ${gap === 1 ? "day" : "days"} before the service target — worth prioritising.`;
  } else if (order.neededBy < order.receivedOn) {
    neededByNote = "Earlier than the order date — looks like a data error, so it is ignored for planning.";
  } else {
    neededByNote = "On or after the service target, so it doesn't bring the deadline forward.";
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/orders"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-ink"
      >
        <span aria-hidden="true">←</span> All orders
      </Link>

      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-mono text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {order.reference}
          </h1>
          <StatusBadge status={order.status} />
          {order.status !== "DELIVERED" &&
            (order.stage === ON_HOLD ? <HoldBadge /> : <StageBadge stage={order.stage} />)}
        </div>
        <p className="mt-2 text-lg font-medium text-ink">{order.customerName}</p>
        <p className="text-sm text-ink-soft">
          {order.email} · {service.label} · target {service.targetWorkingDays} working days
        </p>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <section className="rounded-xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(31,28,24,0.04)]">
            <h2 className="font-display text-lg font-semibold text-ink">Key dates and flags</h2>

            <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                  Due date (service target)
                </dt>
                <dd className="mt-1 font-medium text-ink">{formatDate(order.dueDate)}</dd>
                {delta && <dd className={`text-sm font-medium ${deltaTextClass(order.status)}`}>{delta}</dd>}
                {order.status === "DELIVERED" && (
                  <dd className="text-sm text-ink-soft">Delivered {formatDateDay(order.stageSince)}</dd>
                )}
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                  Current stage since
                </dt>
                <dd className="mt-1 font-medium text-ink">{formatDate(order.stageSince)}</dd>
                <dd className="text-sm text-ink-soft">
                  {order.stage === ON_HOLD
                    ? `On hold — left from ${order.heldFrom ? STAGE_LABELS[order.heldFrom] : "unknown"}`
                    : STAGE_LABELS[order.stage]}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                  Order received
                </dt>
                <dd className="mt-1 font-medium text-ink">{formatDate(order.receivedOn)}</dd>
                <dd className="text-sm text-ink-soft">Day 1 is the first working day after this date.</dd>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                  Customer needs it by
                </dt>
                {order.neededBy ? (
                  <>
                    <dd className="mt-1 font-medium text-ink">{formatDate(order.neededBy)}</dd>
                    <dd className="text-sm text-ink-soft">{neededByNote}</dd>
                  </>
                ) : (
                  <dd className="mt-1 text-ink-faint">Not given by the customer</dd>
                )}
              </div>
            </dl>

            {order.stage === ON_HOLD && (
              <div className="mt-5 rounded-lg border border-[#d3c9ec] bg-hold-soft px-3.5 py-3 text-sm text-hold-deep">
                <p className="font-semibold">Hold reason</p>
                <p className="mt-0.5">{order.holdReason ?? "None recorded"}</p>
                {order.holdReason === MISSING_HOLD_REASON_PLACEHOLDER && (
                  <p className="mt-1 text-xs">
                    The sample data arrived on hold without a reason. A placeholder was stored on
                    import so a held order is never silently blank; new holds always need a real
                    reason.
                  </p>
                )}
              </div>
            )}

            {order.duplicateOf.length > 0 && (
              <div className="mt-4 rounded-lg border border-[#ecd2a0] bg-amber-soft px-3.5 py-3 text-sm text-amber-deep">
                <p className="font-semibold">Possible duplicate of {order.duplicateOf.join(", ")}</p>
                <p className="mt-0.5 text-xs">
                  Same customer email, service, received date and needed-by date. Both orders are
                  kept as separate records; check with the customer before merging anything.
                </p>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(31,28,24,0.04)]">
            <h2 className="font-display text-lg font-semibold text-ink">History</h2>
            <p className="mt-0.5 text-sm text-ink-soft">
              Every change made in the app: what changed, when, and who did it.
            </p>

            <ol className="mt-5 space-y-5 border-l border-line pl-5">
              {history.map((event) => {
                const { title, detail } = describeHistoryEvent(event);
                return (
                  <li key={event.id} className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-brand bg-card"
                    />
                    <p className="text-sm font-semibold text-ink">{title}</p>
                    {detail && <p className="mt-0.5 break-words text-sm text-ink-soft">{detail}</p>}
                    <p className="mt-1 text-xs text-ink-faint">
                      <time dateTime={event.occurredOn}>{formatDate(event.occurredOn)}</time> · by{" "}
                      <span className="font-medium text-ink-soft">{event.actor}</span>
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <OrderActionsPanel order={order} />
          <p className="mt-2 px-1 text-xs leading-relaxed text-ink-faint">
            Every move is checked again on the server. Changes are recorded against the name in
            &ldquo;Working as&rdquo; at the top of the page.
          </p>
        </aside>
      </div>
    </main>
  );
}
