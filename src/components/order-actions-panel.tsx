"use client";

import { useEffect, useState } from "react";
import { OrderActions, type ActionableOrder } from "./order-actions";

/** The action box on the order detail page, with its own confirmation note. */
export function OrderActionsPanel({ order }: { order: ActionableOrder }) {
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <div className="rounded-lg border border-line bg-paper/70 p-3.5">
      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
        Move this order
      </p>
      <OrderActions order={order} size="md" onDone={setNotice} />
      {notice && (
        <p
          role="status"
          className="mt-2.5 rounded-md border border-[#b7d8cf] bg-brand-soft px-2.5 py-1.5 text-xs font-medium text-brand-deep"
        >
          {notice}
        </p>
      )}
    </div>
  );
}
