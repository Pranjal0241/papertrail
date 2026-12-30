import { STAGE_LABELS, type Stage } from "@/lib/config";
import { STATUS_LABELS, type OrderStatus } from "@/lib/orders";

const STATUS_STYLES: Record<OrderStatus, string> = {
  LATE: "border-[#e6b9b0] bg-stamp-soft text-stamp",
  AT_RISK: "border-[#ecd2a0] bg-amber-soft text-amber-deep",
  ON_TRACK: "border-[#b7d8cf] bg-brand-soft text-brand-deep",
  DELIVERED: "border-line bg-paper-deep text-ink-soft",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function StageBadge({ stage }: { stage: Stage }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-md border border-line bg-card px-2 py-0.5 text-xs font-medium text-ink">
      {STAGE_LABELS[stage]}
    </span>
  );
}

export function HoldBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d3c9ec] bg-hold-soft px-2 py-0.5 text-xs font-semibold text-hold-deep">
      <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-current">
        <rect x="1.5" y="0.5" width="2.5" height="9" rx="0.6" />
        <rect x="6" y="0.5" width="2.5" height="9" rx="0.6" />
      </svg>
      On hold
    </span>
  );
}
