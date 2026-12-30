import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET as listOrdersRoute } from "@/app/api/orders/route";
import { GET as getOrderRoute } from "@/app/api/orders/[reference]/route";
import { POST as transitionRoute } from "@/app/api/orders/[reference]/transitions/route";
import { GET as shortlistRoute } from "@/app/api/shortlist/route";
import { POST as statusRoute } from "@/app/api/status/route";
import { prisma } from "@/server/db";
import { seedOrders } from "@/server/seed";
import { rawSampleOrders } from "./sample-orders";

const TODAY = "2027-01-11";
const NOT_FOUND_FOR_CUSTOMER =
  "We couldn't find an order with those details. Check the reference and email and try again.";

// This file exercises the real API route handlers against the real database
// (a throwaway SQLite file created by tests/global-setup.ts).
beforeEach(async () => {
  await seedOrders(prisma, rawSampleOrders());
});

afterAll(async () => {
  await prisma.$disconnect();
});

function requestJson(url: string, body: unknown, method = "POST"): Request {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function postTransition(
  reference: string,
  body: unknown,
  rawBody?: string,
): Promise<{ status: number; body: any }> {
  const request = rawBody
    ? new Request(`http://localhost/api/orders/${reference}/transitions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: rawBody,
      })
    : requestJson(`http://localhost/api/orders/${reference}/transitions`, body);
  const response = await transitionRoute(request, {
    params: Promise.resolve({ reference }),
  });
  return { status: response.status, body: await response.json() };
}

async function lookupStatus(body: unknown): Promise<{ status: number; body: any; text: string }> {
  const response = await statusRoute(requestJson("http://localhost/api/status", body));
  const text = await response.text();
  return { status: response.status, body: JSON.parse(text), text };
}

async function getOrders(query = ""): Promise<{ status: number; body: any }> {
  const response = await listOrdersRoute(new Request(`http://localhost/api/orders${query}`));
  return { status: response.status, body: await response.json() };
}

async function getShortlist(query = ""): Promise<{ status: number; body: any }> {
  const response = await shortlistRoute(new Request(`http://localhost/api/shortlist${query}`));
  return { status: response.status, body: await response.json() };
}

async function orderRow(reference: string) {
  return prisma.order.findUniqueOrThrow({ where: { reference } });
}

async function historyOf(reference: string) {
  return prisma.historyEvent.findMany({
    where: { order: { reference } },
    orderBy: { id: "asc" },
  });
}

// ---------------------------------------------------------------------------

describe("GET /api/orders", () => {
  it("returns all 12 sample orders for the fixed today, most urgent first", async () => {
    const { status, body } = await getOrders();
    expect(status).toBe(200);
    expect(body.today).toBe(TODAY);
    expect(body.orders).toHaveLength(12);
    expect(body.orders.map((order: any) => order.reference)).toEqual([
      // Late
      "PT-1009",
      "PT-1001",
      "PT-1010",
      "PT-1012",
      // At risk
      "PT-1002",
      "PT-1003",
      "PT-1007",
      "PT-1008",
      // On track
      "PT-1006",
      "PT-1004",
      "PT-1011",
      // Delivered
      "PT-1005",
    ]);
  });

  it("adds due date, status, working-days delta and allowed actions", async () => {
    const { body } = await getOrders();
    const byRef = new Map<string, any>(body.orders.map((order: any) => [order.reference, order]));

    expect(byRef.get("PT-1001")).toMatchObject({
      dueDate: "2027-01-07",
      status: "LATE",
      workingDaysToDue: -2,
      stage: "SUBMITTED",
      nextStage: "ISSUED",
      actions: ["advance", "hold"],
      duplicateOf: [],
      neededByEarlierThanDue: false,
    });
    expect(byRef.get("PT-1002")).toMatchObject({
      dueDate: "2027-01-11",
      status: "AT_RISK",
      workingDaysToDue: 0,
      actions: ["advance", "hold"],
    });
    expect(byRef.get("PT-1004")).toMatchObject({
      dueDate: "2027-01-18",
      status: "ON_TRACK",
      stage: "ON_HOLD",
      heldFrom: "RECEIVED",
      holdReason: "Passport scan unreadable",
      nextStage: null,
      actions: ["release"],
    });
    expect(byRef.get("PT-1005")).toMatchObject({
      dueDate: "2026-12-30",
      status: "DELIVERED",
      stage: "DELIVERED",
      nextStage: null,
      actions: [],
    });
    // On hold does not stop the clock: PT-1009 is late while held.
    expect(byRef.get("PT-1009")).toMatchObject({
      dueDate: "2027-01-06",
      status: "LATE",
      workingDaysToDue: -3,
      heldFrom: "DOCS_CHECKED",
      actions: ["release"],
    });
    // Customer needs PT-1007 before the service target date.
    expect(byRef.get("PT-1007")).toMatchObject({
      dueDate: "2027-01-13",
      neededBy: "2027-01-12",
      neededByEarlierThanDue: true,
      status: "AT_RISK",
    });
    expect(byRef.get("PT-1011")).toMatchObject({
      dueDate: "2027-01-22",
      neededBy: "2027-01-14",
      neededByEarlierThanDue: true,
      status: "ON_TRACK",
    });
  });

  it("flags possible duplicates without merging them", async () => {
    const { body } = await getOrders();
    const byRef = new Map<string, any>(body.orders.map((order: any) => [order.reference, order]));

    expect(byRef.get("PT-1007").duplicateOf).toEqual(["PT-1008"]);
    expect(byRef.get("PT-1008").duplicateOf).toEqual(["PT-1007"]);
    expect(byRef.get("PT-1001").duplicateOf).toEqual([]);
  });

  it("filters by stage and by status, separately and together", async () => {
    const late = await getOrders("?status=LATE");
    expect(late.body.orders.map((order: any) => order.reference)).toEqual([
      "PT-1009",
      "PT-1001",
      "PT-1010",
      "PT-1012",
    ]);

    const atRisk = await getOrders("?status=AT_RISK");
    expect(atRisk.body.orders.map((order: any) => order.reference)).toEqual([
      "PT-1002",
      "PT-1003",
      "PT-1007",
      "PT-1008",
    ]);

    const held = await getOrders("?stage=ON_HOLD");
    expect(held.body.orders.map((order: any) => order.reference)).toEqual(["PT-1009", "PT-1004"]);

    const receivedAtRisk = await getOrders("?stage=RECEIVED&status=AT_RISK");
    expect(receivedAtRisk.body.orders.map((order: any) => order.reference)).toEqual([
      "PT-1003",
      "PT-1007",
      "PT-1008",
    ]);

    const delivered = await getOrders("?stage=DELIVERED");
    expect(delivered.body.orders.map((order: any) => order.reference)).toEqual(["PT-1005"]);
  });

  it("rejects unknown filter values", async () => {
    expect(await getOrders("?stage=BOGUS")).toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_STAGE" } },
    });
    expect(await getOrders("?status=LATER")).toMatchObject({
      status: 400,
      body: { error: { code: "INVALID_STATUS" } },
    });
  });
});

describe("GET /api/orders/:reference", () => {
  it("returns the order with its history, oldest first", async () => {
    const response = await getOrderRoute(
      new Request("http://localhost/api/orders/PT-1009"),
      { params: Promise.resolve({ reference: " pt-1009 " }) },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.order).toMatchObject({ reference: "PT-1009", stage: "ON_HOLD", status: "LATE" });
    expect(body.history).toHaveLength(1);
    expect(body.history[0]).toMatchObject({
      type: "IMPORTED",
      actor: "System (import)",
      occurredOn: "2026-12-23",
    });
    expect(body.history[0].note).toContain("No hold reason in the source data");
  });

  it("returns 404 for an unknown reference", async () => {
    const response = await getOrderRoute(
      new Request("http://localhost/api/orders/PT-9999"),
      { params: Promise.resolve({ reference: "PT-9999" }) },
    );
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("ORDER_NOT_FOUND");
  });
});

describe("POST /api/orders/:reference/transitions — valid moves", () => {
  it("advances an order one stage and records who did it, when, and what changed", async () => {
    const res = await postTransition("PT-1002", {
      action: "advance",
      actor: "  Riya Sharma ",
      expectedStage: "DOCS_CHECKED",
    });

    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({
      reference: "PT-1002",
      stage: "SUBMITTED",
      stageSince: TODAY,
      status: "AT_RISK",
      nextStage: "ISSUED",
    });
    expect(res.body.event).toMatchObject({
      type: "ADVANCED",
      fromStage: "DOCS_CHECKED",
      toStage: "SUBMITTED",
      actor: "Riya Sharma",
      occurredOn: TODAY,
      reason: null,
    });

    const row = await orderRow("PT-1002");
    expect(row.stage).toBe("SUBMITTED");
    expect(row.stageSince).toBe(TODAY);

    const history = await historyOf("PT-1002");
    expect(history.map((event) => event.type)).toEqual(["IMPORTED", "ADVANCED"]);
    expect(history[1]).toMatchObject({
      fromStage: "DOCS_CHECKED",
      toStage: "SUBMITTED",
      actor: "Riya Sharma",
      occurredOn: TODAY,
    });

    // The next call moves exactly one more step, never two.
    const second = await postTransition("PT-1002", { action: "advance", actor: "Riya Sharma" });
    expect(second.status).toBe(200);
    expect(second.body.order.stage).toBe("ISSUED");
    expect((await historyOf("PT-1002")).map((event) => event.type)).toEqual([
      "IMPORTED",
      "ADVANCED",
      "ADVANCED",
    ]);
  });

  it("puts an order on hold with a reason, blocks advancing, then releases it back to where it left", async () => {
    const held = await postTransition("PT-1002", {
      action: "hold",
      actor: "Riya",
      reason: "  Passport scan unreadable  ",
      expectedStage: "DOCS_CHECKED",
    });
    expect(held.status).toBe(200);
    expect(held.body.order).toMatchObject({
      stage: "ON_HOLD",
      stageSince: TODAY,
      heldFrom: "DOCS_CHECKED",
      holdReason: "Passport scan unreadable",
      actions: ["release"],
      nextStage: null,
    });
    expect(held.body.event).toMatchObject({
      type: "HELD",
      fromStage: "DOCS_CHECKED",
      toStage: "ON_HOLD",
      reason: "Passport scan unreadable",
      actor: "Riya",
    });

    const advanceWhileHeld = await postTransition("PT-1002", { action: "advance", actor: "Riya" });
    expect(advanceWhileHeld).toMatchObject({
      status: 409,
      body: { error: { code: "ORDER_ON_HOLD" } },
    });

    const released = await postTransition("PT-1002", {
      action: "release",
      actor: "Riya",
      expectedStage: "ON_HOLD",
    });
    expect(released.status).toBe(200);
    expect(released.body.order).toMatchObject({
      stage: "DOCS_CHECKED",
      stageSince: TODAY,
      heldFrom: null,
      holdReason: null,
      actions: ["advance", "hold"],
    });
    expect(released.body.event).toMatchObject({
      type: "RELEASED",
      fromStage: "ON_HOLD",
      toStage: "DOCS_CHECKED",
      actor: "Riya",
    });

    const history = await historyOf("PT-1002");
    expect(history.map((event) => event.type)).toEqual(["IMPORTED", "HELD", "RELEASED"]);
    expect(history.map((event) => event.actor)).toEqual(["System (import)", "Riya", "Riya"]);

    // Once released, the order can advance normally.
    const advanced = await postTransition("PT-1002", { action: "advance", actor: "Riya" });
    expect(advanced.status).toBe(200);
    expect(advanced.body.order.stage).toBe("SUBMITTED");
  });

  it("accepts a lower-case reference in the URL", async () => {
    const res = await postTransition("  pt-1012 ", { action: "advance", actor: "Riya" });
    expect(res.status).toBe(200);
    expect(res.body.order.reference).toBe("PT-1012");
    expect(res.body.order.stage).toBe("SUBMITTED");
  });

  it("lets the seeded on-hold order with no original reason be released", async () => {
    const res = await postTransition("PT-1009", { action: "release", actor: "Riya" });
    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({
      stage: "DOCS_CHECKED",
      heldFrom: null,
      holdReason: null,
      status: "LATE",
    });
  });
});

describe("POST /api/orders/:reference/transitions — the server rejects rule-breaking calls", () => {
  async function expectRejected(
    reference: string,
    body: unknown,
    status: number,
    code: string,
  ): Promise<void> {
    const res = await postTransition(reference, body);
    expect({ status: res.status, code: res.body.error?.code }).toEqual({ status, code });
    expect(typeof res.body.error.message).toBe("string");
  }

  it("rejects bad names, missing reasons and unknown actions (400)", async () => {
    await expectRejected("PT-1002", { action: "advance", actor: "" }, 400, "ACTOR_REQUIRED");
    await expectRejected("PT-1002", { action: "advance" }, 400, "ACTOR_REQUIRED");
    await expectRejected("PT-1002", { action: "advance", actor: "   " }, 400, "ACTOR_REQUIRED");
    await expectRejected("PT-1002", { action: "hold", actor: "Riya" }, 400, "REASON_REQUIRED");
    await expectRejected("PT-1002", { action: "hold", actor: "Riya", reason: "   " }, 400, "REASON_REQUIRED");
    await expectRejected(
      "PT-1002",
      { action: "hold", actor: "Riya", reason: "x".repeat(301) },
      400,
      "REASON_TOO_LONG",
    );
    await expectRejected("PT-1002", { action: "skip", actor: "Riya" }, 400, "UNKNOWN_ACTION");
    await expectRejected("PT-1002", { action: "back", actor: "Riya" }, 400, "UNKNOWN_ACTION");
    await expectRejected("PT-1002", { actor: "Riya" }, 400, "UNKNOWN_ACTION");
    await expectRejected(
      "PT-1002",
      { action: "advance", actor: "Riya", expectedStage: "NOPE" },
      400,
      "INVALID_STAGE",
    );
  });

  it("rejects moves that break the stage rules (409)", async () => {
    // On hold: cannot advance, cannot be put on hold again.
    await expectRejected("PT-1004", { action: "advance", actor: "Riya" }, 409, "ORDER_ON_HOLD");
    await expectRejected(
      "PT-1004",
      { action: "hold", actor: "Riya", reason: "Again" },
      409,
      "ALREADY_ON_HOLD",
    );
    // Not on hold: cannot release.
    await expectRejected("PT-1002", { action: "release", actor: "Riya" }, 409, "NOT_ON_HOLD");
    // Delivered is final.
    await expectRejected("PT-1005", { action: "advance", actor: "Riya" }, 409, "ALREADY_DELIVERED");
    await expectRejected(
      "PT-1005",
      { action: "hold", actor: "Riya", reason: "Too late" },
      409,
      "ALREADY_DELIVERED",
    );
    await expectRejected("PT-1005", { action: "release", actor: "Riya" }, 409, "NOT_ON_HOLD");
    // A screen that thinks the order is in an earlier stage is stale.
    await expectRejected(
      "PT-1002",
      { action: "advance", actor: "Riya", expectedStage: "RECEIVED" },
      409,
      "STALE_ORDER",
    );
  });

  it("returns 404 for an unknown order and 400 for a malformed body", async () => {
    await expectRejected("PT-9999", { action: "advance", actor: "Riya" }, 404, "ORDER_NOT_FOUND");

    const badJson = await postTransition("PT-1002", undefined, "{not json");
    expect(badJson).toMatchObject({ status: 400, body: { error: { code: "INVALID_JSON" } } });

    const arrayBody = await postTransition("PT-1002", ["advance"]);
    expect(arrayBody).toMatchObject({ status: 400, body: { error: { code: "INVALID_INPUT" } } });
  });

  it("leaves the order and its history completely untouched after rejected calls", async () => {
    await postTransition("PT-1002", { action: "hold", actor: "Riya", reason: "" });
    await postTransition("PT-1002", { action: "release", actor: "Riya" });
    await postTransition("PT-1005", { action: "advance", actor: "Riya" });
    await postTransition("PT-1004", { action: "advance", actor: "Riya" });
    await postTransition("PT-1002", { action: "advance", actor: "" });

    expect(await orderRow("PT-1002")).toMatchObject({ stage: "DOCS_CHECKED", stageSince: "2027-01-04" });
    expect((await historyOf("PT-1002")).map((event) => event.type)).toEqual(["IMPORTED"]);

    expect(await orderRow("PT-1005")).toMatchObject({ stage: "DELIVERED" });
    expect((await historyOf("PT-1005")).map((event) => event.type)).toEqual(["IMPORTED"]);

    expect(await orderRow("PT-1004")).toMatchObject({ stage: "ON_HOLD", heldFrom: "RECEIVED" });
    expect((await historyOf("PT-1004")).map((event) => event.type)).toEqual(["IMPORTED"]);
  });

  it("stops a double click from advancing an order twice", async () => {
    const [first, second] = await Promise.all([
      postTransition("PT-1002", { action: "advance", actor: "Riya", expectedStage: "DOCS_CHECKED" }),
      postTransition("PT-1002", { action: "advance", actor: "Riya", expectedStage: "DOCS_CHECKED" }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(first.status === 409 ? first : second).toMatchObject({
      body: { error: { code: "STALE_ORDER" } },
    });
    expect((await orderRow("PT-1002")).stage).toBe("SUBMITTED");
    expect((await historyOf("PT-1002")).map((event) => event.type)).toEqual(["IMPORTED", "ADVANCED"]);
  });
});

describe("POST /api/status — customer lookup", () => {
  it("finds the order with a case-insensitive, space-tolerant reference and email", async () => {
    const res = await lookupStatus({ reference: " pt-1003 ", email: "  MEI.TANAKA@EXAMPLE.COM " });

    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({
      reference: "PT-1003",
      customerName: "Mei Tanaka",
      serviceLabel: "Fingerprinting",
      headline: "We've received your order",
      targetDate: "2027-01-12",
      isOnHold: false,
      isDelivered: false,
      isPastTarget: false,
    });
    expect(res.body.order.steps).toHaveLength(5);
  });

  it("gives the same generic answer for a wrong email or a wrong reference", async () => {
    const wrongEmail = await lookupStatus({ reference: "PT-1003", email: "someone.else@example.com" });
    const wrongReference = await lookupStatus({ reference: "PT-9999", email: "mei.tanaka@example.com" });
    // Email from another real order must not unlock this one.
    const otherCustomer = await lookupStatus({ reference: "PT-1003", email: "asha.menon@example.com" });

    for (const res of [wrongEmail, wrongReference, otherCustomer]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        error: { code: "ORDER_NOT_FOUND", message: NOT_FOUND_FOR_CUSTOMER },
      });
    }
  });

  it("asks for both fields when one is missing", async () => {
    expect(await lookupStatus({ reference: "PT-1003", email: "  " })).toMatchObject({
      status: 400,
      body: { error: { code: "MISSING_DETAILS" } },
    });
    expect(await lookupStatus({ reference: "PT-1003" })).toMatchObject({
      status: 400,
      body: { error: { code: "MISSING_DETAILS" } },
    });
  });

  it("never exposes hold reasons, staff, needed-by dates or internal codes", async () => {
    const held = await lookupStatus({ reference: "PT-1009", email: "owen.clarke@example.com" });
    expect(held.status).toBe(200);
    expect(held.body.order).toMatchObject({
      headline: "Your order is on hold",
      isOnHold: true,
      isPastTarget: true,
      targetDate: "2027-01-06",
    });

    for (const forbidden of [
      "No reason recorded",
      "holdReason",
      "heldFrom",
      "System (import)",
      "neededBy",
      "2027-01-20", // PT-1009's needed-by date
      "ORDER_ON_HOLD",
    ]) {
      expect(held.text).not.toContain(forbidden);
    }
    expect(Object.keys(held.body.order).sort()).toEqual([
      "customerName",
      "headline",
      "isDelivered",
      "isOnHold",
      "isPastTarget",
      "lastUpdatedOn",
      "message",
      "reference",
      "serviceLabel",
      "steps",
      "targetDate",
    ]);

    // Another customer's needed-by date (PT-1007: 12 Jan) must not appear either.
    const neededSoon = await lookupStatus({ reference: "PT-1007", email: "priya.nair@example.com" });
    expect(neededSoon.status).toBe(200);
    expect(neededSoon.text).not.toContain("2027-01-12");

    // A hold reason typed by staff stays internal.
    await postTransition("PT-1002", {
      action: "hold",
      actor: "Riya",
      reason: "INTERNAL: suspected fraudulent document",
    });
    const hiddenReason = await lookupStatus({
      reference: "PT-1002",
      email: "daniel.okoro@example.com",
    });
    expect(hiddenReason.status).toBe(200);
    expect(hiddenReason.body.order).toMatchObject({ headline: "Your order is on hold", isOnHold: true });
    expect(hiddenReason.text).not.toContain("fraudulent");
    expect(hiddenReason.text).not.toContain("Riya");
  });

  it("reflects moves made by the ops team in plain language", async () => {
    const before = await lookupStatus({ reference: "PT-1003", email: "mei.tanaka@example.com" });
    expect(before.body.order.headline).toBe("We've received your order");

    await postTransition("PT-1003", { action: "advance", actor: "Riya" });
    const afterOne = await lookupStatus({ reference: "PT-1003", email: "mei.tanaka@example.com" });
    expect(afterOne.body.order).toMatchObject({
      headline: "Your documents have been checked",
      isPastTarget: false,
    });
    expect(afterOne.body.order.steps.map((step: any) => step.state)).toEqual([
      "DONE",
      "CURRENT",
      "UPCOMING",
      "UPCOMING",
      "UPCOMING",
    ]);

    await postTransition("PT-1003", { action: "advance", actor: "Riya" });
    const afterTwo = await lookupStatus({ reference: "PT-1003", email: "mei.tanaka@example.com" });
    expect(afterTwo.body.order.headline).toBe("Your application has been submitted");
    expect(afterTwo.body.order.steps.slice(0, 3).map((step: any) => [step.state, step.date])).toEqual([
      ["DONE", "2027-01-07"],
      ["DONE", TODAY],
      ["CURRENT", TODAY],
    ]);
  });

  it("shows a delivered order as complete", async () => {
    const res = await lookupStatus({ reference: "PT-1005", email: "sara.haddad@example.com" });
    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({
      headline: "Your document has been delivered",
      isDelivered: true,
      isPastTarget: false,
    });
    expect(res.body.order.steps.every((step: any) => step.state === "DONE")).toBe(true);
  });
});

describe("GET /api/shortlist — Part 2", () => {
  it("picks the top 10 open orders by default and leaves the rest visible", async () => {
    const { status, body } = await getShortlist();
    expect(status).toBe(200);
    expect(body.today).toBe(TODAY);
    expect(body.picks.map((pick: any) => pick.order.reference)).toEqual([
      "PT-1001",
      "PT-1012",
      "PT-1010",
      "PT-1002",
      "PT-1003",
      "PT-1007",
      "PT-1008",
      "PT-1011",
      "PT-1006",
      "PT-1009",
    ]);
    expect(body.picks.map((pick: any) => pick.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(body.picks[9]).toMatchObject({ blocked: true, status: "LATE" });
    expect(body.notPicked.map((entry: any) => entry.order.reference)).toEqual(["PT-1004"]);
    expect(body.counts).toEqual({ open: 11, workable: 9, blocked: 2, delivered: 1 });
  });

  it("honours a different capacity and rejects nonsense values", async () => {
    const three = await getShortlist("?limit=3");
    expect(three.body.picks.map((pick: any) => pick.order.reference)).toEqual([
      "PT-1001",
      "PT-1012",
      "PT-1010",
    ]);

    for (const query of ["?limit=0", "?limit=-1", "?limit=abc", "?limit=51", "?limit=2.5"]) {
      expect(await getShortlist(query)).toMatchObject({
        status: 400,
        body: { error: { code: "INVALID_LIMIT" } },
      });
    }
  });
});

describe("seeding", () => {
  it("is repeatable and never duplicates orders or history", async () => {
    await seedOrders(prisma, rawSampleOrders());
    await seedOrders(prisma, rawSampleOrders());

    expect(await prisma.order.count()).toBe(12);
    expect(await prisma.historyEvent.count()).toBe(12);
  });
});
