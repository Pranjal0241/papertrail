import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header } from "@/components/header";
import { getToday } from "@/lib/config";
import { formatDate } from "@/lib/format";
import "./globals.css";

export const metadata: Metadata = {
  title: "PaperTrail · Order desk",
  description:
    "Track document orders: working-day due dates, holds, history and a customer status page.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const todayLabel = formatDate(getToday());

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-paper font-sans text-ink antialiased">
        <Header todayLabel={todayLabel} />
        <div className="flex-1">{children}</div>
        <footer className="border-t border-line bg-card/60">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-ink-faint sm:px-6 lg:px-8">
            <p>PaperTrail demo · sample data · working days are Monday to Friday.</p>
            <p className="font-mono">Today is fixed at {todayLabel}</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
