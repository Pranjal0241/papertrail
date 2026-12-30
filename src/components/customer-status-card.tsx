import type { CustomerOrderView, CustomerStep } from "@/lib/customer";
import { formatDate } from "@/lib/format";

function StepMarker({ state }: { state: CustomerStep["state"] }) {
  if (state === "DONE") {
    return (
      <span
        aria-hidden="true"
        className="relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-card"
      >
        <svg
          viewBox="0 0 16 16"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      </span>
    );
  }

  if (state === "CURRENT") {
    return (
      <span
        aria-hidden="true"
        className="relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-brand bg-brand-soft"
      >
        <span className="h-2 w-2 rounded-full bg-brand" />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="relative z-10 mt-0.5 block h-6 w-6 shrink-0 rounded-full border border-line bg-card"
    />
  );
}

/**
 * What a customer sees after entering their reference and email.
 * Renders only the allow-listed CustomerOrderView — no internal notes,
 * staff names, hold reasons or needed-by dates.
 */
export function CustomerStatusCard({ view }: { view: CustomerOrderView }) {
  const firstName = view.customerName.split(" ")[0] || view.customerName;

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_2px_12px_rgba(31,28,24,0.06)]">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-paper/70 px-5 py-4 sm:px-7">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">
            PaperTrail · Order status
          </p>
          <p className="mt-1 font-mono text-sm font-semibold text-ink">{view.reference}</p>
        </div>
        <div className="text-right text-xs text-ink-soft">
          <p className="text-sm font-medium text-ink">{view.serviceLabel}</p>
          <p>Last updated {formatDate(view.lastUpdatedOn)}</p>
        </div>
      </header>

      <div className="px-5 py-6 sm:px-7">
        <p className="text-sm text-ink-soft">Hello {firstName},</p>
        <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          {view.headline}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">{view.message}</p>

        {view.isPastTarget && (
          <p className="mt-4 rounded-lg border border-[#ecd2a0] bg-amber-soft px-3.5 py-2.5 text-sm text-amber-deep">
            This order is taking longer than our usual target. We&apos;re sorry for the wait — your
            order is still with our team.
          </p>
        )}

        <ol className="mt-7">
          {view.steps.map((step, index) => {
            const isLast = index === view.steps.length - 1;
            return (
              <li key={step.key} className="relative flex gap-3.5 pb-6 last:pb-0">
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[11px] top-7 h-[calc(100%-1.75rem)] w-px ${
                      step.state === "DONE" ? "bg-brand/45" : "bg-line"
                    }`}
                  />
                )}
                <StepMarker state={step.state} />
                <div className="pt-0.5">
                  <p
                    className={`text-sm ${
                      step.state === "UPCOMING"
                        ? "text-ink-faint"
                        : step.state === "CURRENT"
                          ? "font-semibold text-ink"
                          : "font-medium text-ink-soft"
                    }`}
                  >
                    {step.label}
                    {step.state === "CURRENT" && (
                      <span className="sr-only"> — current step</span>
                    )}
                  </p>
                  {step.date && (
                    <p className="mt-0.5 text-xs text-ink-faint">
                      {step.state === "CURRENT" ? "Since " : ""}
                      {formatDate(step.date)}
                    </p>
                  )}
                  {step.state === "CURRENT" && view.isOnHold && (
                    <p className="mt-0.5 text-xs font-medium text-hold-deep">
                      Paused while the order is on hold
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-4 py-3">
          <span className="text-sm text-ink-soft">
            {view.isDelivered ? "Delivered on" : "Target date"}
          </span>
          <span className="font-mono text-sm font-semibold text-ink">
            {formatDate(view.isDelivered ? view.lastUpdatedOn : view.targetDate)}
          </span>
        </div>
        <p className="mt-2.5 text-xs text-ink-faint">
          Target dates are counted in working days (Monday to Friday).
        </p>
      </div>
    </article>
  );
}
