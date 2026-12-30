"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActor } from "@/lib/use-actor";

const NAV = [
  { href: "/orders", label: "Orders" },
  { href: "/shortlist", label: "Today's list" },
  { href: "/track", label: "Track an order" },
];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Header({ todayLabel }: { todayLabel: string }) {
  const pathname = usePathname() ?? "";
  const isCustomerPage = pathname.startsWith("/track");
  const [actor, updateActor] = useActor();

  return (
    <header className="border-b border-line bg-card">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/orders" className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 place-items-center rounded-md bg-brand font-display text-lg font-bold text-card"
          >
            P
          </span>
          <span className="font-display text-xl font-semibold tracking-tight text-ink">
            PaperTrail
          </span>
          <span className="hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-faint sm:inline">
            Order desk
          </span>
        </Link>

        <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-brand-soft text-brand-deep"
                    : "text-ink-soft hover:bg-paper-deep hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="text-right leading-tight">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
              Today (fixed)
            </p>
            <p className="font-mono text-xs font-medium text-ink">{todayLabel}</p>
          </div>

          {!isCustomerPage && (
            <label className="flex items-center gap-2 text-xs text-ink-soft">
              <span className="font-medium">Working as</span>
              <input
                type="text"
                value={actor}
                onChange={(event) => updateActor(event.target.value)}
                maxLength={80}
                placeholder="Your name"
                aria-label="Working as (your name)"
                autoComplete="name"
                className="w-36 rounded-md border border-line bg-paper px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-faint focus:border-brand"
              />
            </label>
          )}
        </div>
      </div>
    </header>
  );
}
