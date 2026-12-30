import type { Metadata } from "next";
import { TrackForm } from "@/components/track-form";

export const metadata: Metadata = {
  title: "Track your order · PaperTrail",
};

export default function TrackPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">For customers</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        Where is my order?
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
        Enter the order reference from your confirmation email and the email address you used. We
        will show you where things stand, in plain words.
      </p>

      <TrackForm />
    </main>
  );
}
