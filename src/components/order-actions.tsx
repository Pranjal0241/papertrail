"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { postTransition } from "@/lib/client-api";
import { STAGE_LABELS, type OrderStage, type Stage } from "@/lib/config";
import { MAX_REASON_LENGTH, type OrderAction } from "@/lib/orders";
import { useActor } from "@/lib/use-actor";

/** The minimum an action button needs to know about an order. */
export interface ActionableOrder {
  reference: string;
  stage: OrderStage;
  actions: OrderAction[];
  nextStage: Stage | null;
  heldFrom: Stage | null;
}

interface OrderActionsProps {
  order: ActionableOrder;
  size?: "sm" | "md";
  /** Called after the server accepts a change, with a sentence for the page banner. */
  onDone?: (message: string) => void;
}

/**
 * Buttons for moving an order forward, putting it on hold (with a reason) or
 * taking it off hold. The buttons are only a convenience: every rule is
 * enforced again by the server, and any rejection is shown right here.
 */
export function OrderActions({ order, size = "sm", onDone }: OrderActionsProps) {
  const router = useRouter();
  const [actor] = useActor();
  const [pending, setPending] = useState<OrderAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [holdOpen, setHoldOpen] = useState(false);
  const [reason, setReason] = useState("");

  if (order.actions.length === 0) {
    return <p className="text-xs text-ink-faint">No further actions — order is complete.</p>;
  }

  const buttonBase =
    size === "sm"
      ? "rounded-md px-2.5 py-1.5 text-xs"
      : "rounded-lg px-3.5 py-2 text-sm";
  const primary = `${buttonBase} font-semibold bg-brand text-card transition-colors hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-60`;
  const secondary = `${buttonBase} font-medium border border-line bg-card text-ink-soft transition-colors hover:border-ink-faint hover:text-ink disabled:cursor-not-allowed disabled:opacity-60`;
  const quiet = `${buttonBase} font-medium text-ink-soft transition-colors hover:text-ink disabled:opacity-60`;

  async function run(action: OrderAction, holdReason?: string) {
    setError(null);

    if (!actor.trim()) {
      setError("Enter your name under “Working as” (top right) before making changes.");
      return;
    }

    setPending(action);
    const result = await postTransition(order.reference, {
      action,
      actor,
      reason: holdReason,
      expectedStage: order.stage,
    });
    setPending(null);

    if (!result.ok) {
      // If someone else changed the order first, pull the latest version so the
      // row stops showing the stale stage, and keep the explanation on screen.
      if (result.code === "STALE_ORDER") router.refresh();
      setError(result.message);
      return;
    }

    setHoldOpen(false);
    setReason("");

    let message: string;
    if (action === "advance") {
      message = `${order.reference} moved to ${order.nextStage ? STAGE_LABELS[order.nextStage] : "the next stage"}.`;
    } else if (action === "hold") {
      message = `${order.reference} is now on hold.`;
    } else {
      message = `${order.reference} is off hold and back in ${order.heldFrom ? STAGE_LABELS[order.heldFrom] : "its previous stage"}.`;
    }

    onDone?.(message);
    router.refresh();
  }

  function handleHoldSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run("hold", reason);
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {order.actions.includes("advance") && order.nextStage && (
          <button
            type="button"
            className={primary}
            onClick={() => void run("advance")}
            disabled={pending !== null}
          >
            {pending === "advance" ? "Moving…" : `Move to ${STAGE_LABELS[order.nextStage]}`}
          </button>
        )}

        {order.actions.includes("hold") && (
          <button
            type="button"
            className={secondary}
            onClick={() => {
              setHoldOpen((open) => !open);
              setError(null);
            }}
            disabled={pending !== null}
            aria-expanded={holdOpen}
          >
            Put on hold…
          </button>
        )}

        {order.actions.includes("release") && (
          <button
            type="button"
            className={primary}
            onClick={() => void run("release")}
            disabled={pending !== null}
          >
            {pending === "release" ? "Releasing…" : "Take off hold"}
          </button>
        )}
      </div>

      {holdOpen && order.actions.includes("hold") && (
        <form
          onSubmit={handleHoldSubmit}
          className="flex w-full min-w-[210px] max-w-xs flex-col gap-1.5 rounded-lg border border-line bg-paper p-2.5"
        >
          <label
            htmlFor={`hold-reason-${order.reference}`}
            className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-soft"
          >
            Reason for holding (required)
          </label>
          <input
            id={`hold-reason-${order.reference}`}
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={MAX_REASON_LENGTH}
            placeholder="e.g. Passport scan unreadable"
            autoFocus
            className="w-full rounded-md border border-line bg-card px-2 py-1.5 text-sm text-ink placeholder:text-ink-faint focus:border-brand"
          />
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              disabled={pending !== null}
              className={`${buttonBase} font-semibold bg-stamp text-white transition-colors hover:bg-[#932e21] disabled:cursor-not-allowed disabled:opacity-60`}
            >
              {pending === "hold" ? "Holding…" : "Confirm hold"}
            </button>
            <button
              type="button"
              className={quiet}
              onClick={() => {
                setHoldOpen(false);
                setReason("");
                setError(null);
              }}
              disabled={pending !== null}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="max-w-[260px] text-xs font-medium leading-snug text-stamp">
          {error}
        </p>
      )}
    </div>
  );
}
