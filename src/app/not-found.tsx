import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-20 text-center sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">404</p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-2 text-sm text-ink-soft">
        The order reference or link may be wrong. Try the order list, or check the link again.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/orders"
          className="rounded-md bg-brand px-3.5 py-2 text-sm font-medium text-card transition-colors hover:bg-brand-deep"
        >
          Go to orders
        </Link>
        <Link
          href="/track"
          className="rounded-md border border-line bg-card px-3.5 py-2 text-sm font-medium text-ink-soft transition-colors hover:border-ink-faint hover:text-ink"
        >
          Track an order as a customer
        </Link>
      </div>
    </main>
  );
}
