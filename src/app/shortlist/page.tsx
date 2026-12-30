import type { Metadata } from "next";
import Link from "next/link";
import { HoldBadge, StatusBadge } from "@/components/badges";
import { getToday, SERVICES } from "@/lib/config";
import { formatDate } from "@/lib/format";
import {
  DEFAULT_SHORTLIST_LIMIT,
  MAX_SHORTLIST_LIMIT,
  describePickReason,
  nextStepLabel,
  parseShortlistLimit,
  type RankedOrder,
} from "@/lib/shortlist";
import { getShortlist } from "@/server/order-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Today's list · PaperTrail",
};

function PickRow({ entry, rank }: { entry: RankedOrder; rank: number }) {
  return (
    <li className="flex gap-4 px-4 py-4 sm:px-5">
      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full border border-brand/25 bg-brand-soft font-mono text-sm font-semibold text-brand-deep">
        {rank}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Link
            href={`/orders/${entry.order.reference}`}
            className="font-mono text-sm font-semibold text-brand-deep underline decoration-brand/30 underline-offset-4 hover:decoration-brand"
          >
            {entry.order.reference}
          </Link>
          <span className="text-sm font-semibold text-ink">{entry.order.customerName}</span>
          <span className="text-xs text-ink-faint">{SERVICES[entry.order.service].label}</span>
          {entry.blocked && <HoldBadge />}
          <StatusBadge status={entry.status} />
        </div>

        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{describePickReason(entry)}</p>

        <p className="mt-1 text-xs leading-relaxed text-ink-faint">
          Next step:{" "}
          <span className="font-medium text-ink-soft">{nextStepLabel(entry)}</span>
          {entry.blocked && entry.order.holdReason ? (
            <>
              {" "}
              · Hold reason: <span className="italic">“{entry.order.holdReason}”</span>
            </>
          ) : null}
        </p>
      </div>
    </li>
  );
}

export default async function ShortlistPage({
  searchParams,
}: {
  searchParams: Promise<{ limit?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawLimit = Array.isArray(params.limit) ? params.limit[0] : params.limit;
  const parsed = parseShortlistLimit(rawLimit ?? null);
  const limit = parsed.ok ? parsed.limit : DEFAULT_SHORTLIST_LIMIT;

  const today = getToday();
  const { picks, notPicked, counts } = await getShortlist(limit, today);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
          Operations · start of day
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Today&apos;s list
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          You have time for <strong className="font-semibold text-ink">{limit}</strong> of your{" "}
          <strong className="font-semibold text-ink">{counts.open}</strong> open orders today. Work
          down this list from the top: it is ordered so the promise closest to breaking gets picked
          up first.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-3">
        <form
          method="get"
          action="/shortlist"
          className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-card p-4"
        >
          <div>
            <label
              htmlFor="limit"
              className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-faint"
            >
              Time for how many orders?
            </label>
            <input
              id="limit"
              name="limit"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_SHORTLIST_LIMIT}
              defaultValue={limit}
              className="mt-1 w-24 rounded-md border border-line bg-paper px-3 py-1.5 font-mono text-sm text-ink focus:border-brand"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-brand px-3.5 py-2 text-sm font-semibold text-card transition-colors hover:bg-brand-deep"
          >
            Update list
          </button>
          {!parsed.ok && (
            <p role="alert" className="w-full text-xs font-medium text-stamp sm:w-auto sm:max-w-xs">
              {parsed.message} Showing the default of {DEFAULT_SHORTLIST_LIMIT} instead.
            </p>
          )}
        </form>

        <p className="text-xs leading-relaxed text-ink-soft">
          <span className="font-mono font-semibold text-ink">{counts.workable}</span> can move today ·{" "}
          <span className="font-mono font-semibold text-ink">{counts.blocked}</span> on hold ·{" "}
          <span className="font-mono font-semibold text-ink">{counts.delivered}</span> delivered
          <br />
          {picks.length} picked{notPicked.length > 0 ? ` · ${notPicked.length} outside the list` : ""}
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-xl border border-line bg-card shadow-[0_1px_2px_rgba(31,28,24,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h2 className="font-display text-lg font-semibold text-ink">
                Pick these {picks.length}
              </h2>
              <span className="text-xs text-ink-faint">
                In this order · as of {formatDate(today)}
              </span>
            </div>

            {picks.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-ink-soft">
                Nothing to work on — there are no open orders.
              </p>
            ) : (
              <ol className="divide-y divide-line-soft">
                {picks.map((pick) => (
                  <PickRow key={pick.order.reference} entry={pick} rank={pick.rank} />
                ))}
              </ol>
            )}
          </section>

          {notPicked.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-line bg-card/70">
              <div className="border-b border-line px-4 py-3 sm:px-5">
                <h2 className="font-display text-base font-semibold text-ink">
                  Outside the list ({notPicked.length})
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                  Open orders that didn&apos;t fit into {limit} today. They move up as the ones above
                  get done.
                </p>
              </div>
              <ol className="divide-y divide-line-soft">
                {notPicked.map((entry, index) => (
                  <PickRow
                    key={entry.order.reference}
                    entry={entry}
                    rank={picks.length + index + 1}
                  />
                ))}
              </ol>
            </section>
          )}
        </div>

        <aside className="rounded-xl border border-line bg-card p-5 lg:sticky lg:top-6 lg:self-start">
          <h2 className="font-display text-lg font-semibold text-ink">How this list is built</h2>
          <ol className="mt-3 list-decimal space-y-2.5 pl-4 text-sm leading-relaxed text-ink-soft marker:font-mono marker:text-xs marker:text-ink-faint">
            <li>
              <span className="font-medium text-ink">Planning deadline.</span> Each open order gets
              the earlier of its service target date and the date the customer says they need it
              (ignored if missing or before the order date).
            </li>
            <li>
              <span className="font-medium text-ink">Earliest deadline first.</span> Most overdue at
              the top, then due today, then the soonest due.
            </li>
            <li>
              <span className="font-medium text-ink">Ties.</span> The order that has been in its
              current stage longest goes first.
            </li>
            <li>
              <span className="font-medium text-ink">On hold last.</span> Held orders can&apos;t
              move until they are released, so they only fill spare capacity.
            </li>
          </ol>
          <p className="mt-4 border-t border-line-soft pt-3 text-xs leading-relaxed text-ink-faint">
            Late and At risk on the Orders page always follow the service target. This list also
            respects an earlier customer needed-by date, so it can pull an &ldquo;On track&rdquo;
            order up.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-ink-faint">
            Possible duplicates are flagged rather than merged, so a repeated order still gets a
            look.
          </p>
        </aside>
      </div>
    </main>
  );
}
