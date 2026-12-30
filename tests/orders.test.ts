import { describe, expect, it } from "vitest";
import { makeOrder } from "./factories";
import {
  allowedActions,
  applyTransition,
  dueDateFor,
  nextStageOf,
  statusOf,
  workingDaysToDue,
  type OrderRecord,
} from "@/lib/orders";

const TODAY = "2027-01-11"; // Monday

// POLICE_CERT received 2026-12-24 is due 2027-01-07.
const policeOrder = (overrides: Partial<OrderRecord> = {}) =>
  makeOrder({ service: "POLICE_CERT", receivedOn: "2026-12-24", stageSince: "2026-12-30", ...overrides });

describe("dueDateFor", () => {
  it("uses the service target in working days", () => {
    expect(dueDateFor({ service: "POLICE_CERT", receivedOn: "2026-12-24" })).toBe("2027-01-07");
    expect(dueDateFor({ service: "APOSTILLE", receivedOn: "2026-12-31" })).toBe("2027-01-11");
    expect(dueDateFor({ service: "FINGERPRINT", receivedOn: "2027-01-08" })).toBe("2027-01-13");
  });
});

describe("statusOf", () => {
  it("flags an order as late once the due date has passed", () => {
    const order = policeOrder({ stage: "SUBMITTED" }); // due 2027-01-07
    expect(statusOf(order, "2027-01-08")).toBe("LATE");
    expect(statusOf(order, TODAY)).toBe("LATE");
  });

  it("is at risk on the due date itself, not late", () => {
    const order = makeOrder({ service: "APOSTILLE", receivedOn: "2026-12-31" }); // due 2027-01-11
    expect(dueDateFor(order)).toBe(TODAY);
    expect(statusOf(order, TODAY)).toBe("AT_RISK");
    expect(statusOf(order, "2027-01-12")).toBe("LATE");
  });

  it("is at risk up to and including 2 working days before the due date", () => {
    const order = makeOrder({ service: "FINGERPRINT", receivedOn: "2027-01-08" }); // due Wed 2027-01-13
    expect(statusOf(order, "2027-01-11")).toBe("AT_RISK"); // 2 working days before
    expect(statusOf(order, "2027-01-12")).toBe("AT_RISK"); // 1 working day before
    expect(statusOf(order, "2027-01-13")).toBe("AT_RISK"); // due today
    expect(statusOf(order, "2027-01-08")).toBe("ON_TRACK"); // 3 working days before
  });

  it("counts the at-risk window in working days, so a weekend does not use it up", () => {
    // Due Tuesday 2027-01-12: on Friday 8 Jan there are 2 working days left.
    const order = makeOrder({ service: "FINGERPRINT", receivedOn: "2027-01-07" }); // due Tue 2027-01-12
    expect(statusOf(order, "2027-01-08")).toBe("AT_RISK");
    expect(statusOf(order, "2027-01-07")).toBe("ON_TRACK");
  });

  it("never flags a delivered order as late or at risk", () => {
    const order = policeOrder({ stage: "DELIVERED", stageSince: "2027-01-05" });
    expect(statusOf(order, "2027-01-06")).toBe("DELIVERED");
    expect(statusOf(order, "2027-02-01")).toBe("DELIVERED");
  });

  it("keeps the due-date clock running while an order is on hold", () => {
    const order = policeOrder({ stage: "ON_HOLD", heldFrom: "RECEIVED", holdReason: "Waiting" });
    expect(statusOf(order, "2027-01-06")).toBe("AT_RISK");
    expect(statusOf(order, TODAY)).toBe("LATE");
  });
});

describe("workingDaysToDue", () => {
  it("is negative when late, zero when due today, positive when early", () => {
    const late = policeOrder();
    expect(workingDaysToDue(late, TODAY)).toBe(-2);
    const dueToday = makeOrder({ service: "APOSTILLE", receivedOn: "2026-12-31" });
    expect(workingDaysToDue(dueToday, TODAY)).toBe(0);
    const later = makeOrder({ service: "FINGERPRINT", receivedOn: "2027-01-08" });
    expect(workingDaysToDue(later, TODAY)).toBe(2);
  });
});

describe("stage moves", () => {
  it("each stage has exactly one possible next stage", () => {
    expect(nextStageOf("RECEIVED")).toBe("DOCS_CHECKED");
    expect(nextStageOf("DOCS_CHECKED")).toBe("SUBMITTED");
    expect(nextStageOf("SUBMITTED")).toBe("ISSUED");
    expect(nextStageOf("ISSUED")).toBe("DELIVERED");
    expect(nextStageOf("DELIVERED")).toBeNull();
    expect(nextStageOf("ON_HOLD")).toBeNull();
  });

  it("lists the actions the UI may offer", () => {
    expect(allowedActions({ stage: "RECEIVED" })).toEqual(["advance", "hold"]);
    expect(allowedActions({ stage: "ISSUED" })).toEqual(["advance", "hold"]);
    expect(allowedActions({ stage: "ON_HOLD" })).toEqual(["release"]);
    expect(allowedActions({ stage: "DELIVERED" })).toEqual([]);
  });
});

describe("applyTransition", () => {
  it("advances one stage and stamps todays date", () => {
    const order = makeOrder({ stage: "RECEIVED", stageSince: "2027-01-04" });
    const result = applyTransition(order, { action: "advance", actor: "Riya" }, TODAY);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.order.stage).toBe("DOCS_CHECKED");
    expect(result.order.stageSince).toBe(TODAY);
    expect(result.event).toEqual({
      type: "ADVANCED",
      fromStage: "RECEIVED",
      toStage: "DOCS_CHECKED",
      reason: null,
      actor: "Riya",
      note: null,
      occurredOn: TODAY,
    });
  });

  it("walks an order through all five stages one step at a time", () => {
    let order = makeOrder();
    const seen: string[] = [order.stage];
    for (const expected of ["DOCS_CHECKED", "SUBMITTED", "ISSUED", "DELIVERED"]) {
      const result = applyTransition(order, { action: "advance", actor: "Riya" }, TODAY);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      order = result.order;
      expect(order.stage).toBe(expected);
      seen.push(order.stage);
    }
    expect(seen).toEqual(["RECEIVED", "DOCS_CHECKED", "SUBMITTED", "ISSUED", "DELIVERED"]);
  });

  it("does not mutate the order it was given", () => {
    const order = makeOrder();
    const snapshot = structuredClone(order);
    applyTransition(order, { action: "hold", actor: "Riya", reason: "Waiting for passport" }, TODAY);
    applyTransition(order, { action: "advance", actor: "Riya" }, TODAY);
    expect(order).toEqual(snapshot);
  });

  it("rejects moving a delivered order", () => {
    const order = makeOrder({ stage: "DELIVERED", stageSince: "2027-01-05" });
    const result = applyTransition(order, { action: "advance", actor: "Riya" }, TODAY);
    expect(result).toMatchObject({ ok: false, kind: "CONFLICT", code: "ALREADY_DELIVERED" });
  });

  it("rejects an unknown action, so there is no way to skip or go backwards", () => {
    const order = makeOrder({ stage: "RECEIVED" });
    for (const action of ["skip", "back", "reject", "", undefined, 42]) {
      const result = applyTransition(order, { action, actor: "Riya" }, TODAY);
      expect(result).toMatchObject({ ok: false, kind: "INVALID_INPUT", code: "UNKNOWN_ACTION" });
    }
  });

  it("requires a non-empty actor name for every action", () => {
    const order = makeOrder();
    for (const action of ["advance", "hold"]) {
      const result = applyTransition(order, { action, actor: "   ", reason: "Waiting" }, TODAY);
      expect(result).toMatchObject({ ok: false, kind: "INVALID_INPUT", code: "ACTOR_REQUIRED" });
    }
    const held = makeOrder({ stage: "ON_HOLD", heldFrom: "RECEIVED", holdReason: "Waiting" });
    expect(applyTransition(held, { action: "release", actor: "" }, TODAY)).toMatchObject({
      ok: false,
      code: "ACTOR_REQUIRED",
    });
    expect(applyTransition(order, { action: "advance" }, TODAY)).toMatchObject({
      ok: false,
      code: "ACTOR_REQUIRED",
    });
  });

  it("trims the actor name before recording it", () => {
    const result = applyTransition(makeOrder(), { action: "advance", actor: "  Riya Sharma  " }, TODAY);
    expect(result.ok && result.event.actor).toBe("Riya Sharma");
  });

  describe("putting an order on hold", () => {
    it("works from every stage except Delivered and remembers where it left", () => {
      for (const stage of ["RECEIVED", "DOCS_CHECKED", "SUBMITTED", "ISSUED"] as const) {
        const order = makeOrder({ stage, stageSince: "2027-01-04" });
        const result = applyTransition(
          order,
          { action: "hold", actor: "Riya", reason: "  Passport scan unreadable  " },
          TODAY,
        );
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.order).toMatchObject({
          stage: "ON_HOLD",
          stageSince: TODAY,
          heldFrom: stage,
          holdReason: "Passport scan unreadable",
        });
        expect(result.event).toMatchObject({
          type: "HELD",
          fromStage: stage,
          toStage: "ON_HOLD",
          reason: "Passport scan unreadable",
          actor: "Riya",
          occurredOn: TODAY,
        });
      }
    });

    it("requires a real reason", () => {
      for (const reason of [undefined, "", "   ", null, 7]) {
        const result = applyTransition(makeOrder(), { action: "hold", actor: "Riya", reason }, TODAY);
        expect(result).toMatchObject({ ok: false, kind: "INVALID_INPUT", code: "REASON_REQUIRED" });
      }
    });

    it("rejects an over-long reason", () => {
      const result = applyTransition(
        makeOrder(),
        { action: "hold", actor: "Riya", reason: "x".repeat(301) },
        TODAY,
      );
      expect(result).toMatchObject({ ok: false, code: "REASON_TOO_LONG" });
    });

    it("rejects holding a delivered order or an order already on hold", () => {
      const delivered = makeOrder({ stage: "DELIVERED" });
      expect(
        applyTransition(delivered, { action: "hold", actor: "Riya", reason: "Too late" }, TODAY),
      ).toMatchObject({ ok: false, kind: "CONFLICT", code: "ALREADY_DELIVERED" });

      const held = makeOrder({ stage: "ON_HOLD", heldFrom: "RECEIVED", holdReason: "Waiting" });
      expect(
        applyTransition(held, { action: "hold", actor: "Riya", reason: "Again" }, TODAY),
      ).toMatchObject({ ok: false, kind: "CONFLICT", code: "ALREADY_ON_HOLD" });
    });
  });

  describe("taking an order off hold", () => {
    it("returns it to the stage it left and clears the hold fields", () => {
      const held = makeOrder({
        stage: "ON_HOLD",
        stageSince: "2026-12-29",
        heldFrom: "DOCS_CHECKED",
        holdReason: "Passport scan unreadable",
      });
      const result = applyTransition(held, { action: "release", actor: "Riya" }, TODAY);

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.order).toMatchObject({
        stage: "DOCS_CHECKED",
        stageSince: TODAY,
        heldFrom: null,
        holdReason: null,
      });
      expect(result.event).toMatchObject({
        type: "RELEASED",
        fromStage: "ON_HOLD",
        toStage: "DOCS_CHECKED",
        actor: "Riya",
        occurredOn: TODAY,
      });
    });

    it("rejects taking an order off hold when it is not on hold", () => {
      for (const stage of ["RECEIVED", "SUBMITTED", "DELIVERED"] as const) {
        const result = applyTransition(makeOrder({ stage }), { action: "release", actor: "Riya" }, TODAY);
        expect(result).toMatchObject({ ok: false, kind: "CONFLICT", code: "NOT_ON_HOLD" });
      }
    });

    it("refuses to release an on-hold order that has lost its heldFrom stage", () => {
      const broken = makeOrder({ stage: "ON_HOLD", heldFrom: null, holdReason: "Waiting" });
      const result = applyTransition(broken, { action: "release", actor: "Riya" }, TODAY);
      expect(result).toMatchObject({ ok: false, kind: "CONFLICT", code: "MISSING_HELD_FROM" });
    });
  });

  describe("advancing while on hold", () => {
    it("is rejected until the order is released", () => {
      const held = makeOrder({ stage: "ON_HOLD", heldFrom: "RECEIVED", holdReason: "Waiting" });
      const result = applyTransition(held, { action: "advance", actor: "Riya" }, TODAY);
      expect(result).toMatchObject({ ok: false, kind: "CONFLICT", code: "ORDER_ON_HOLD" });
    });
  });

  describe("expectedStage guard", () => {
    it("accepts a matching expectedStage", () => {
      const result = applyTransition(
        makeOrder({ stage: "RECEIVED" }),
        { action: "advance", actor: "Riya", expectedStage: "RECEIVED" },
        TODAY,
      );
      expect(result.ok).toBe(true);
    });

    it("rejects a stale screen so a double click cannot advance twice", () => {
      const first = applyTransition(
        makeOrder({ stage: "RECEIVED" }),
        { action: "advance", actor: "Riya", expectedStage: "RECEIVED" },
        TODAY,
      );
      expect(first.ok).toBe(true);
      if (!first.ok) return;

      const second = applyTransition(
        first.order,
        { action: "advance", actor: "Riya", expectedStage: "RECEIVED" },
        TODAY,
      );
      expect(second).toMatchObject({ ok: false, kind: "CONFLICT", code: "STALE_ORDER" });
      expect(first.order.stage).toBe("DOCS_CHECKED");
    });

    it("rejects an invalid expectedStage value", () => {
      const result = applyTransition(
        makeOrder(),
        { action: "advance", actor: "Riya", expectedStage: "BOGUS" },
        TODAY,
      );
      expect(result).toMatchObject({ ok: false, kind: "INVALID_INPUT", code: "INVALID_STAGE" });
    });
  });
});
