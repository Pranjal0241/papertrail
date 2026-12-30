import { describe, expect, it } from "vitest";
import { makeOrder } from "./factories";
import { buildCustomerView, CUSTOMER_HOLD_MESSAGE } from "@/lib/customer";
import type { HistoryRecord } from "@/lib/orders";

const TODAY = "2027-01-11";

const importEvent = (occurredOn: string): Pick<HistoryRecord, "type" | "toStage" | "occurredOn"> => ({
  type: "IMPORTED",
  toStage: "RECEIVED",
  occurredOn,
});

describe("buildCustomerView", () => {
  it("returns only the allow-listed fields", () => {
    const order = makeOrder({ stage: "RECEIVED", stageSince: "2027-01-08" });
    const view = buildCustomerView(order, [importEvent("2027-01-08")], TODAY);

    expect(Object.keys(view).sort()).toEqual(
      [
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
      ].sort(),
    );
  });

  it("describes the current stage in plain words with a five-step timeline", () => {
    const order = makeOrder({
      service: "APOSTILLE",
      receivedOn: "2027-01-04",
      stage: "SUBMITTED",
      stageSince: "2027-01-08",
    });
    const view = buildCustomerView(
      order,
      [
        { type: "IMPORTED", toStage: "RECEIVED", occurredOn: "2027-01-04" },
        { type: "ADVANCED", toStage: "DOCS_CHECKED", occurredOn: "2027-01-06" },
        { type: "ADVANCED", toStage: "SUBMITTED", occurredOn: "2027-01-08" },
      ],
      TODAY,
    );

    expect(view.headline).toBe("Your application has been submitted");
    expect(view.serviceLabel).toBe("Apostille");
    expect(view.targetDate).toBe("2027-01-13"); // 7 working days starting Tue 5 Jan
    expect(view.isDelivered).toBe(false);
    expect(view.isOnHold).toBe(false);
    expect(view.isPastTarget).toBe(false);
    expect(view.steps.map((step) => [step.key, step.state, step.date])).toEqual([
      ["RECEIVED", "DONE", "2027-01-04"],
      ["DOCS_CHECKED", "DONE", "2027-01-06"],
      ["SUBMITTED", "CURRENT", "2027-01-08"],
      ["ISSUED", "UPCOMING", null],
      ["DELIVERED", "UPCOMING", null],
    ]);
  });

  it("only shows step dates that are actually known", () => {
    // A freshly imported order has no history for the middle steps.
    const order = makeOrder({
      service: "POLICE_CERT",
      receivedOn: "2026-12-24",
      stage: "SUBMITTED",
      stageSince: "2026-12-30",
    });
    const view = buildCustomerView(order, [importEvent("2026-12-24")], TODAY);
    const dates = Object.fromEntries(view.steps.map((step) => [step.key, step.date]));

    expect(dates.RECEIVED).toBe("2026-12-24");
    expect(dates.DOCS_CHECKED).toBeNull();
    expect(dates.SUBMITTED).toBe("2026-12-30"); // current step: stageSince
    expect(dates.ISSUED).toBeNull();
  });

  it("says an order is on hold without revealing the hold reason or the internal history", () => {
    const secret = "INTERNAL: customer shouted at staff, check fraud flag";
    const order = makeOrder({
      stage: "ON_HOLD",
      stageSince: "2027-01-06",
      heldFrom: "DOCS_CHECKED",
      holdReason: secret,
      neededBy: "2027-01-12",
    });

    const view = buildCustomerView(
      order,
      [
        { type: "IMPORTED", toStage: "RECEIVED", occurredOn: "2027-01-04" },
        { type: "HELD", toStage: "ON_HOLD", occurredOn: "2027-01-06" },
      ],
      TODAY,
    );

    const payload = JSON.stringify(view);
    expect(view.isOnHold).toBe(true);
    expect(view.headline).toBe("Your order is on hold");
    expect(view.message).toContain(CUSTOMER_HOLD_MESSAGE);
    expect(view.message).toContain("Documents checked");
    expect(payload).not.toContain(secret);
    expect(payload).not.toContain("holdReason");
    expect(payload).not.toContain("heldFrom");
    expect(payload).not.toContain("neededBy");
    expect(payload).not.toContain("2027-01-12");
    // The step it was paused at is still the current step.
    expect(view.steps.map((step) => step.state)).toEqual([
      "DONE",
      "CURRENT",
      "UPCOMING",
      "UPCOMING",
      "UPCOMING",
    ]);
  });

  it("marks a delivered order complete and never as past target", () => {
    const order = makeOrder({
      service: "APOSTILLE",
      receivedOn: "2026-12-21",
      stage: "DELIVERED",
      stageSince: "2027-01-05",
    });
    const view = buildCustomerView(order, [importEvent("2026-12-21")], TODAY);

    expect(view.isDelivered).toBe(true);
    expect(view.isPastTarget).toBe(false);
    expect(view.headline).toBe("Your document has been delivered");
    expect(view.steps.every((step) => step.state === "DONE")).toBe(true);
    expect(view.steps[4].date).toBe("2027-01-05");
  });

  it("tells us when an open order is past its target date", () => {
    const order = makeOrder({
      service: "POLICE_CERT",
      receivedOn: "2026-12-24", // due 2027-01-07
      stage: "SUBMITTED",
      stageSince: "2026-12-30",
    });
    expect(buildCustomerView(order, [], "2027-01-07").isPastTarget).toBe(false);
    expect(buildCustomerView(order, [], "2027-01-08").isPastTarget).toBe(true);
  });

  it("returns to the normal timeline once a hold is released", () => {
    const order = makeOrder({
      service: "POLICE_CERT",
      receivedOn: "2027-01-04",
      stage: "ISSUED",
      stageSince: "2027-01-11",
    });
    const view = buildCustomerView(
      order,
      [
        { type: "IMPORTED", toStage: "RECEIVED", occurredOn: "2027-01-04" },
        { type: "HELD", toStage: "ON_HOLD", occurredOn: "2027-01-06" },
        { type: "RELEASED", toStage: "DOCS_CHECKED", occurredOn: "2027-01-07" },
        { type: "ADVANCED", toStage: "SUBMITTED", occurredOn: "2027-01-08" },
        { type: "ADVANCED", toStage: "ISSUED", occurredOn: "2027-01-11" },
      ],
      TODAY,
    );

    expect(view.isOnHold).toBe(false);
    expect(view.headline).toBe("Your document has been issued");
    expect(view.steps.map((step) => [step.key, step.state, step.date])).toEqual([
      ["RECEIVED", "DONE", "2027-01-04"],
      ["DOCS_CHECKED", "DONE", "2027-01-07"],
      ["SUBMITTED", "DONE", "2027-01-08"],
      ["ISSUED", "CURRENT", "2027-01-11"],
      ["DELIVERED", "UPCOMING", null],
    ]);
  });
});
