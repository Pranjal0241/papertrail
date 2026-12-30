import { describe, expect, it } from "vitest";
import {
  addWorkingDays,
  dueDateFrom,
  HOLIDAYS,
  isWorkingDay,
  workingDaysBetween,
} from "@/lib/calendar";
import { addDays, isIsoDate } from "@/lib/dates";

describe("dates", () => {
  it("accepts real calendar dates only", () => {
    expect(isIsoDate("2027-01-11")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true); // leap year
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("2027-02-30")).toBe(false);
    expect(isIsoDate("2027-1-1")).toBe(false);
    expect(isIsoDate("11/01/2027")).toBe(false);
    expect(isIsoDate("")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });

  it("adds calendar days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });
});

describe("isWorkingDay", () => {
  it("counts Monday to Friday and not the weekend", () => {
    expect(isWorkingDay("2027-01-11")).toBe(true); // Monday
    expect(isWorkingDay("2027-01-15")).toBe(true); // Friday
    expect(isWorkingDay("2027-01-16")).toBe(false); // Saturday
    expect(isWorkingDay("2027-01-17")).toBe(false); // Sunday
  });

  it("skips configured holidays when one is supplied", () => {
    const holidays = new Set(["2027-01-13"]);
    expect(isWorkingDay("2027-01-13")).toBe(true); // default: holidays ignored
    expect(isWorkingDay("2027-01-13", holidays)).toBe(false);
    expect(HOLIDAYS.size).toBe(0);
  });
});

describe("addWorkingDays", () => {
  it("never counts the starting date", () => {
    expect(addWorkingDays("2027-01-11", 0)).toBe("2027-01-11");
    expect(addWorkingDays("2027-01-11", 1)).toBe("2027-01-12");
  });

  it("jumps over the weekend", () => {
    expect(addWorkingDays("2027-01-08", 1)).toBe("2027-01-11"); // Fri -> Mon
    expect(addWorkingDays("2027-01-08", 2)).toBe("2027-01-12"); // Fri -> Tue
    expect(addWorkingDays("2027-01-11", 5)).toBe("2027-01-18"); // Mon -> next Mon
    expect(addWorkingDays("2027-01-11", 10)).toBe("2027-01-25");
  });

  it("starts counting on Monday when the start date is a weekend", () => {
    expect(addWorkingDays("2027-01-09", 1)).toBe("2027-01-11"); // Sat -> Mon
    expect(addWorkingDays("2027-01-10", 3)).toBe("2027-01-13"); // Sun -> Wed
  });

  it("can skip a holiday", () => {
    const holidays = new Set(["2026-12-25"]);
    expect(addWorkingDays("2026-12-24", 1)).toBe("2026-12-25");
    expect(addWorkingDays("2026-12-24", 1, holidays)).toBe("2026-12-28");
  });

  it("rejects negative or fractional counts", () => {
    expect(() => addWorkingDays("2027-01-11", -1)).toThrow(RangeError);
    expect(() => addWorkingDays("2027-01-11", 1.5)).toThrow(RangeError);
  });
});

describe("workingDaysBetween", () => {
  it("is zero for the same day", () => {
    expect(workingDaysBetween("2027-01-11", "2027-01-11")).toBe(0);
  });

  it("counts working days after the start date up to and including the end date", () => {
    expect(workingDaysBetween("2027-01-08", "2027-01-11")).toBe(1); // Fri -> Mon
    expect(workingDaysBetween("2027-01-11", "2027-01-18")).toBe(5); // Mon -> next Mon
    expect(workingDaysBetween("2027-01-09", "2027-01-10")).toBe(0); // weekend only
  });

  it("is negative when the end date is earlier", () => {
    expect(workingDaysBetween("2027-01-11", "2027-01-08")).toBe(-1);
    expect(workingDaysBetween("2027-01-11", "2027-01-07")).toBe(-2);
  });
});

describe("dueDateFrom (Day 1 = first working day after the order is received)", () => {
  it("matches the sample orders", () => {
    expect(dueDateFrom("2026-12-24", 10)).toBe("2027-01-07"); // PT-1001, late by 2 wd on 11 Jan
    expect(dueDateFrom("2026-12-31", 7)).toBe("2027-01-11"); // PT-1002, due today
    expect(dueDateFrom("2027-01-08", 3)).toBe("2027-01-13"); // PT-1007/1008, at risk
    expect(dueDateFrom("2027-01-02", 10)).toBe("2027-01-15"); // PT-1006, received on a Saturday
    expect(dueDateFrom("2026-12-21", 7)).toBe("2026-12-30"); // PT-1005
    expect(dueDateFrom("2026-12-30", 7)).toBe("2027-01-08"); // PT-1010
    expect(dueDateFrom("2027-01-08", 10)).toBe("2027-01-22"); // PT-1011
  });

  it("starts on Monday for a weekend order", () => {
    expect(dueDateFrom("2027-01-09", 1)).toBe("2027-01-11");
  });
});
