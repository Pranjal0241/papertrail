import type { Metadata } from "next";
import { OrdersView } from "@/components/orders-view";
import { getToday } from "@/lib/config";
import { listOrders } from "@/server/order-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Orders · PaperTrail",
};

export default async function OrdersPage() {
  const today = getToday();
  const orders = await listOrders({}, today);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Operations</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Order desk
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Every order with its working-day due date, flagged the moment it needs attention. Move an
          order one step forward, put it on hold with a reason, or open it to see its full history.
        </p>
      </div>

      <OrdersView orders={orders} />
    </main>
  );
}
