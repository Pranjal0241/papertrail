import { describe, expect, it } from "vitest";
import {
  describeDueDelta,
  formatDate,
  formatDateDay,
  formatDateShort,
  workingDaysPhrase,
} from "@/lib/format";

describe("format helpers", () => {
  it("formats ISO dates in fixed English, so server and browser always agree", () => {
    expect(formatDate("2027-01-11")).toBe("Mon 11 Jan 2027");
    expect(formatDate("2027-01-07")).toBe("Thu 7 Jan 2027");
    expect(formatDate("2026-12-31")).toBe("Thu 31 Dec 2026");
    expect(formatDateDay("2027-01-11")).toBe("Mon 11 Jan");
    expect(formatDateShort("2027-01-11")).toBe("11 Jan 2027");
  });

  it("describes how far an order is from its due date", () => {
    expect(describeDueDelta(-2, "LATE")).toBe("2 working days late");
    expect(describeDueDelta(-1, "LATE")).toBe("1 working day late");
    expect(describeDueDelta(0, "AT_RISK")).toBe("Due today");
    expect(describeDueDelta(1, "AT_RISK")).toBe("Due in 1 working day");
    expect(describeDueDelta(4, "ON_TRACK")).toBe("Due in 4 working days");
    expect(describeDueDelta(-2, "DELIVERED")).toBeNull();
  });

  it("uses the singular only for one working day", () => {
    expect(workingDaysPhrase(0)).toBe("0 working days");
    expect(workingDaysPhrase(1)).toBe("1 working day");
    expect(workingDaysPhrase(-3)).toBe("3 working days");
  });
});
