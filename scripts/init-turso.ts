import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { PrismaClient } from "@prisma/client";
import { createClient } from "@libsql/client";
import { seedOrders } from "../src/server/seed";

/**
 * One-off setup for the hosted Turso database used on Vercel.
 *
 * Creates the schema from prisma/turso.sql and seeds the sample orders only
 * when the database is empty. Safe to re-run; existing data is never wiped.
 * Credentials come from TURSO_DATABASE_URL and TURSO_AUTH_TOKEN (loaded from
 * .env.local if present, e.g. after `vercel env pull`).
 */
async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // No .env.local: rely on real environment variables.
  }

  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url) {
    throw new Error(
      "TURSO_DATABASE_URL is not set. Link the Vercel project and run `vercel env pull .env.local` first.",
    );
  }

  const libsql = createClient({ url, authToken });
  try {
    const schemaPresent = await libsql.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'Order'",
    );
    if (schemaPresent.rows.length === 0) {
      const schema = readFileSync(path.join(process.cwd(), "prisma", "turso.sql"), "utf8");
      await libsql.executeMultiple(schema);
      console.log("Created Turso schema.");
    }

    const adapter = new PrismaLibSQL({ url, authToken });
    const prisma = new PrismaClient({ adapter });
    try {
      const existing = await prisma.order.count();
      if (existing > 0) {
        console.log(`Turso already has ${existing} orders; leaving existing data untouched.`);
        return;
      }

      const raw = JSON.parse(readFileSync(path.join(process.cwd(), "orders.json"), "utf8"));
      const summary = await seedOrders(prisma, raw);
      console.log(`Seeded ${summary.orders} orders into Turso.`);
    } finally {
      await prisma.$disconnect();
    }
  } finally {
    libsql.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
