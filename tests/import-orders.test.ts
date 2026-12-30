import { describe, expect, it } from "vitest";
import {
  MISSING_HOLD_REASON_PLACEHOLDER,
  normalizeImportedOrder,
  normalizeImportedOrders,
} from "@/lib/import-orders";
import { rawSampleOrders } from "./sample-orders";

describe("importing orders.json", () => {
  it("loads all 12 sample orders", () => {
    const imported = normalizeImportedOrders(rawSampleOrders());
    expect(imported).toHaveLength(12);
    expect(imported.map((entry) => entry.order.reference)).toEqual([
      "PT-1001",
      "PT-1002",
      "PT-1003",
      "PT-1004",
      "PT-1005",
      "PT-1006",
      "PT-1007",
      "PT-1008",
      "PT-1009",
      "PT-1010",
      "PT-1011",
      "PT-1012",
    ]);
  });

  it("tidies PT-1003's email and leaves a note for the history", () => {
    const imported = normalizeImportedOrders(rawSampleOrders());
    const pt1003 = imported.find((entry) => entry.order.reference === "PT-1003")!;

    expect(pt1003.order.email).toBe("mei.tanaka@example.com");
    expect(pt1003.notes[0]).toContain("Email tidied on import");
  });

  it("keeps a valid hold reason as-is", () => {
    const imported = normalizeImportedOrders(rawSampleOrders());
    const pt1004 = imported.find((entry) => entry.order.reference === "PT-1004")!;

    expect(pt1004.order).toMatchObject({
      stage: "ON_HOLD",
      heldFrom: "RECEIVED",
      holdReason: "Passport scan unreadable",
    });
    expect(pt1004.notes).toEqual([]);
  });

  it("fills a placeholder reason for PT-1009 and records why", () => {
    const imported = normalizeImportedOrders(rawSampleOrders());
    const pt1009 = imported.find((entry) => entry.order.reference === "PT-1009")!;

    expect(pt1009.order.holdReason).toBe(MISSING_HOLD_REASON_PLACEHOLDER);
    expect(pt1009.order.heldFrom).toBe("DOCS_CHECKED");
    expect(pt1009.notes[0]).toContain("No hold reason");
  });

  it("keeps PT-1007 and PT-1008 as two separate orders", () => {
    const imported = normalizeImportedOrders(rawSampleOrders());
    const pair = imported.filter((entry) => ["PT-1007", "PT-1008"].includes(entry.order.reference));
    expect(pair).toHaveLength(2);
    expect(pair[0].order).toMatchObject({ customerName: "Priya Nair", email: "priya.nair@example.com" });
    expect(pair[1].order).toMatchObject({ customerName: "Priya Nair", email: "priya.nair@example.com" });
  });

  it("normalises reference and email, and clears hold details on non-held orders", () => {
    const raw = rawSampleOrders();
    const messy = {
      ...(raw[0] as Record<string, unknown>),
      reference: "  pt-2001 ",
      email: "  Someone@Example.COM ",
      heldFrom: "RECEIVED",
      holdReason: "Leftover hold data",
    };
    const { order, notes } = normalizeImportedOrder(messy, 0);

    expect(order.reference).toBe("PT-2001");
    expect(order.email).toBe("someone@example.com");
    expect(order.heldFrom).toBeNull();
    expect(order.holdReason).toBeNull();
    expect(notes.join(" ")).toContain("Hold details");
  });

  it("refuses to import nonsense", () => {
    const raw = rawSampleOrders() as Record<string, unknown>[];
    expect(() => normalizeImportedOrder({ ...raw[0], service: "PASSPORT" }, 0)).toThrow(/entry #1 is invalid/);
    expect(() => normalizeImportedOrder({ ...raw[0], receivedOn: "2027-02-30" }, 0)).toThrow(/receivedOn/);
    expect(() => normalizeImportedOrder({ ...raw[0], stage: "ON_HOLD", heldFrom: null }, 0)).toThrow(/heldFrom is missing/);
    expect(() => normalizeImportedOrders([raw[0], raw[0]])).toThrow(/Duplicate reference "PT-1001"/);
    expect(() => normalizeImportedOrders({ nope: true })).toThrow(/array/);
  });
});
