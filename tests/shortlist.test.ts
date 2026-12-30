import { describe, expect, it } from "vitest";
import { makeOrder } from "./factories";
import { sampleOrders } from "./sample-orders";
import {
  buildShortlist,
  DEFAULT_SHORTLIST_LIMIT,
  describePickReason,
  describeUrgency,
  nextStepLabel,
  parseShortlistLimit,
  rankOpenOrders,
} from "@/lib/shortlist";

const TODAY = "2027-01-11";

describe("Part 2 shortlist on the sample data", () => {
  const orders = sampleOrders();

  it("ranks the 11 open orders as expected", () => {
    const ranked = rankOpenOrders(orders, TODAY);
    expect(ranked.map((entry) => entry.order.reference)).toEqual([
      "PT-1001", // late 2 wd, due 7 Jan
      "PT-1012", // late 1 wd, due 8 Jan, in stage since 6 Jan
      "PT-1010", // late 1 wd, due 8 Jan, in stage since 8 Jan
      "PT-1002", // due today
      "PT-1003", // due 12 Jan (in stage since 7 Jan)
      "PT-1007", // customer needs it 12 Jan (target 13 Jan)
      "PT-1008", // possible duplicate of PT-1007
      "PT-1011", // customer needs it 14 Jan (target 22 Jan)
      "PT-1006", // due 15 Jan
      "PT-1009", // on hold (late), blocked -> last
      "PT-1004", // on hold (on track), blocked -> last
    ]);
  });

  it("picks the top 10 by default and explains why", () => {
    const result = buildShortlist(orders, TODAY, DEFAULT_SHORTLIST_LIMIT);

    expect(result.picks.map((pick) => pick.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(result.picks.map((pick) => pick.order.reference)).toEqual([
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
    expect(result.notPicked.map((entry) => entry.order.reference)).toEqual(["PT-1004"]);
    expect(result.counts).toEqual({ open: 11, workable: 9, blocked: 2, delivered: 1 });

    // Deadlines: earliest of the service target and the customer's needed-by date.
    const byRef = new Map(result.picks.map((pick) => [pick.order.reference, pick]));
    expect(byRef.get("PT-1011")).toMatchObject({
      planningDeadline: "2027-01-14",
      deadlineSource: "NEEDED_BY",
      dueDate: "2027-01-22",
    });
    expect(byRef.get("PT-1006")).toMatchObject({
      planningDeadline: "2027-01-15",
      deadlineSource: "DUE",
    });
    expect(byRef.get("PT-1009")).toMatchObject({ blocked: true, status: "LATE", workingDaysToDue: -3 });
    expect(byRef.get("PT-1012")).toMatchObject({ duplicateOf: [], status: "LATE" });
    expect(byRef.get("PT-1007")?.duplicateOf).toEqual(["PT-1008"]);
    expect(byRef.get("PT-1008")?.duplicateOf).toEqual(["PT-1007"]);
  });

  it("respects a smaller capacity, so the cut-off is visible", () => {
    const top5 = buildShortlist(orders, TODAY, 5);
    expect(top5.picks.map((pick) => pick.order.reference)).toEqual([
      "PT-1001",
      "PT-1012",
      "PT-1010",
      "PT-1002",
      "PT-1003",
    ]);
    expect(top5.notPicked).toHaveLength(6);
    expect(buildShortlist(orders, TODAY, 1).picks[0].order.reference).toBe("PT-1001");
  });

  it("never picks more orders than are open", () => {
    const result = buildShortlist(orders, TODAY, 50);
    expect(result.picks).toHaveLength(11);
    expect(result.notPicked).toHaveLength(0);
    expect(result.picks.some((pick) => pick.order.reference === "PT-1005")).toBe(false); // delivered
  });
});

describe("shortlist rules on single orders", () => {
  it("uses the service due date when the customer's needed-by date is later or missing", () => {
    const [later] = rankOpenOrders(
      [makeOrder({ reference: "A", service: "FINGERPRINT", receivedOn: "2027-01-08", neededBy: "2027-02-01" })],
      TODAY,
    );
    expect(later).toMatchObject({ deadlineSource: "DUE", planningDeadline: "2027-01-13" });

    const [missing] = rankOpenOrders(
      [makeOrder({ reference: "B", service: "FINGERPRINT", receivedOn: "2027-01-08", neededBy: null })],
      TODAY,
    );
    expect(missing).toMatchObject({ deadlineSource: "DUE", planningDeadline: "2027-01-13" });
  });

  it("ignores a needed-by date that is before the order was received", () => {
    const [entry] = rankOpenOrders(
      [makeOrder({ service: "FINGERPRINT", receivedOn: "2027-01-08", neededBy: "2026-12-01" })],
      TODAY,
    );
    expect(entry).toMatchObject({ deadlineSource: "DUE", planningDeadline: "2027-01-13" });
  });

  it("uses the customer's needed-by date when it is earlier than the service target", () => {
    const [entry] = rankOpenOrders(
      [makeOrder({ service: "FINGERPRINT", receivedOn: "2027-01-08", neededBy: "2027-01-12" })],
      TODAY,
    );
    expect(entry).toMatchObject({ deadlineSource: "NEEDED_BY", planningDeadline: "2027-01-12" });
  });

  it("explains urgency in words", () => {
    expect(describeUrgency({ status: "LATE", workingDaysToDue: -2 })).toBe("2 working days late");
    expect(describeUrgency({ status: "LATE", workingDaysToDue: -1 })).toBe("1 working day late");
    expect(describeUrgency({ status: "AT_RISK", workingDaysToDue: 0 })).toBe("Due today");
    expect(describeUrgency({ status: "AT_RISK", workingDaysToDue: 1 })).toBe("Due in 1 working day");
    expect(describeUrgency({ status: "ON_TRACK", workingDaysToDue: 4 })).toBe("Due in 4 working days");
    expect(describeUrgency({ status: "DELIVERED", workingDaysToDue: -8 })).toBe("Delivered");
  });
});

describe("shortlist explanations", () => {
  const ranked = rankOpenOrders(sampleOrders(), TODAY);
  const byRef = new Map(ranked.map((entry) => [entry.order.reference, entry]));

  it("explains a late order against its target date", () => {
    expect(describePickReason(byRef.get("PT-1001")!)).toBe(
      "2 working days late against a target of Thu 7 Jan.",
    );
  });

  it("explains an order due today", () => {
    expect(describePickReason(byRef.get("PT-1002")!)).toBe("Due today (target Mon 11 Jan).");
  });

  it("mentions a customer needed-by date that beats the target, and possible duplicates", () => {
    expect(describePickReason(byRef.get("PT-1007")!)).toBe(
      "Due in 2 working days (target Wed 13 Jan). The customer needs it Tue 12 Jan, earlier than the service target. Possible duplicate of PT-1008.",
    );
  });

  it("explains why a held order ranks last", () => {
    expect(describePickReason(byRef.get("PT-1009")!)).toBe(
      "On hold (left from Documents checked) — it can't move until it's taken off hold. 3 working days late against a target of Wed 6 Jan.",
    );
  });

  it("flags a customer needed-by date that has already passed", () => {
    const [entry] = rankOpenOrders(
      [makeOrder({ service: "POLICE_CERT", receivedOn: "2027-01-04", neededBy: "2027-01-08" })],
      TODAY,
    );
    expect(describePickReason(entry)).toBe(
      "Due in 5 working days (target Mon 18 Jan). The customer needed it 1 working day ago (Fri 8 Jan).",
    );
  });

  it("says what the next step would be", () => {
    expect(nextStepLabel(byRef.get("PT-1001")!)).toBe("Move to Issued");
    expect(nextStepLabel(byRef.get("PT-1003")!)).toBe("Move to Documents checked");
    expect(nextStepLabel(byRef.get("PT-1009")!)).toBe("Take off hold, back to Documents checked");
    expect(nextStepLabel(byRef.get("PT-1004")!)).toBe("Take off hold, back to Received");
  });
});

describe("parseShortlistLimit", () => {
  it("defaults to 10 when nothing is given", () => {
    expect(parseShortlistLimit(null)).toEqual({ ok: true, limit: 10 });
    expect(parseShortlistLimit(undefined)).toEqual({ ok: true, limit: 10 });
    expect(parseShortlistLimit("")).toEqual({ ok: true, limit: 10 });
  });

  it("accepts whole numbers within range", () => {
    expect(parseShortlistLimit("5")).toEqual({ ok: true, limit: 5 });
    expect(parseShortlistLimit(" 50 ")).toEqual({ ok: true, limit: 50 });
  });

  it("rejects anything else", () => {
    for (const raw of ["0", "-3", "51", "abc", "2.5", "1e2"]) {
      expect(parseShortlistLimit(raw).ok).toBe(false);
    }
  });
});
