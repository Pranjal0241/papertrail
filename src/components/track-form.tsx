"use client";

import { useState, type FormEvent } from "react";
import { postJson } from "@/lib/client-api";
import type { CustomerOrderView } from "@/lib/customer";
import { CustomerStatusCard } from "./customer-status-card";

/**
 * Customer lookup form: reference + email, answered by POST /api/status.
 * Only the customer-safe view is ever returned or rendered.
 */
export function TrackForm() {
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<CustomerOrderView | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!reference.trim() || !email.trim()) {
      setError("Enter both your order reference and email address.");
      return;
    }

    setPending(true);
    const result = await postJson<{ order: CustomerOrderView }>("/api/status", {
      reference,
      email,
    });
    setPending(false);

    if (!result.ok) {
      setOrder(null);
      setError(result.message);
      return;
    }

    setOrder(result.data.order);
  }

  if (order) {
    return (
      <div className="mt-8">
        <CustomerStatusCard view={order} />
        <button
          type="button"
          onClick={() => {
            setOrder(null);
            setError(null);
          }}
          className="mt-4 rounded-lg border border-line bg-card px-3.5 py-2 text-sm font-medium text-ink-soft transition-colors hover:border-ink-faint hover:text-ink"
        >
          Check another order
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mt-8 rounded-xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(31,28,24,0.04)] sm:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="reference" className="block text-sm font-medium text-ink">
            Order reference
          </label>
          <input
            id="reference"
            name="reference"
            type="text"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="PT-1001"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="mt-1.5 w-full rounded-lg border border-line bg-paper px-3 py-2.5 font-mono text-sm text-ink placeholder:text-ink-faint focus:border-brand"
          />
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-ink">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className="mt-1.5 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-brand"
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-[#e6b9b0] bg-stamp-soft px-3.5 py-2.5 text-sm font-medium text-stamp"
        >
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-card transition-colors hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Checking…" : "Show my order status"}
        </button>
        <p className="text-xs text-ink-faint">
          For your privacy, an order is only shown when both the reference and email match.
        </p>
      </div>

      <p className="mt-4 border-t border-line-soft pt-3 text-xs leading-relaxed text-ink-faint">
        Demo tip: try <span className="font-mono text-ink-soft">PT-1001</span> with{" "}
        <span className="font-mono text-ink-soft">asha.menon@example.com</span> — or{" "}
        <span className="font-mono text-ink-soft">PT-1009</span> with{" "}
        <span className="font-mono text-ink-soft">owen.clarke@example.com</span> to see an order on
        hold.
      </p>
    </form>
  );
}
