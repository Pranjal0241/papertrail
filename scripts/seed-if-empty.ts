import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { seedOrders } from "../src/server/seed";

/**
 * First-boot seeding for deployed environments.
 *
 * `npm run db:reset` deliberately wipes and reseeds. Production restarts must
 * not do that, so this only seeds when the database has no orders yet.
 * Run `prisma db push --skip-generate` first (see the start:prod script).
 */
async function main() {
  try {
    process.loadEnvFile();
  } catch {
    // No .env file: rely on real environment variables.
  }

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.order.count();
    if (existing > 0) {
      console.log(`Database already has ${existing} orders; keeping existing data.`);
      return;
    }

    const file = path.join(process.cwd(), "orders.json");
    const raw = JSON.parse(readFileSync(file, "utf8"));
    const summary = await seedOrders(prisma, raw);
    console.log(`Seeded ${summary.orders} orders into an empty database.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
