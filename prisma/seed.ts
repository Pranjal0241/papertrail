import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { getToday, STAGE_LABELS, ORDER_STAGES } from "../src/lib/config";
import { dueDateFor, ORDER_STATUSES, statusOf, STATUS_LABELS, type OrderRecord } from "../src/lib/orders";
import { seedOrders } from "../src/server/seed";

async function main() {
  // tsx doesn't read .env automatically (Next.js does), so load it here to make
  // APP_TODAY and DATABASE_URL in .env behave the same for the seed as for the app.
  try {
    process.loadEnvFile();
  } catch {
    // No .env file: fall back to real environment variables and the defaults.
  }

  const prisma = new PrismaClient();
  try {
    const file = path.join(process.cwd(), "orders.json");
    const raw = JSON.parse(readFileSync(file, "utf8"));

    const summary = await seedOrders(prisma, raw);
    console.log(`Seeded ${summary.orders} orders from orders.json.`);

    for (const { reference, notes } of summary.notes) {
      console.log(`  data note ${reference}: ${notes.join(" ")}`);
    }

    // Show what the ops team would see today, so the seed output can be checked at a glance.
    const today = getToday();
    const rows = await prisma.order.findMany({ include: { history: true } });
    const records = rows.map((row) => row as unknown as OrderRecord);

    const stageCounts = new Map<string, number>();
    const statusCounts = new Map<string, number>();
    for (const order of records) {
      stageCounts.set(order.stage, (stageCounts.get(order.stage) ?? 0) + 1);
      const status = statusOf(order, today);
      statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
    }

    console.log(`\nToday is ${today} (override with APP_TODAY).`);
    for (const stage of ORDER_STAGES) {
      const count = stageCounts.get(stage) ?? 0;
      if (count) console.log(`  ${STAGE_LABELS[stage].padEnd(18)} ${count}`);
    }
    console.log("");
    for (const status of ORDER_STATUSES) {
      console.log(`  ${STATUS_LABELS[status].padEnd(12)} ${statusCounts.get(status) ?? 0}`);
    }
    console.log("");
    for (const order of records.sort((a, b) => a.reference.localeCompare(b.reference))) {
      console.log(
        `  ${order.reference}  ${STAGE_LABELS[order.stage].padEnd(18)} due ${dueDateFor(order)}  ${STATUS_LABELS[statusOf(order, today)]}`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
