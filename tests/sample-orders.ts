import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { normalizeImportedOrders } from "@/lib/import-orders";
import type { OrderRecord } from "@/lib/orders";

const samplePath = fileURLToPath(new URL("../orders.json", import.meta.url));

/** The raw JSON from orders.json, exactly as shipped. */
export function rawSampleOrders(): unknown[] {
  return JSON.parse(readFileSync(samplePath, "utf8"));
}

/** The sample orders after the same import normalisation the seed uses. */
export function sampleOrders(): OrderRecord[] {
  return normalizeImportedOrders(rawSampleOrders()).map((entry) => entry.order);
}
