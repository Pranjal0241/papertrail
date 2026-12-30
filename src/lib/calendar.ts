import { addDays, weekday } from "./dates";

/**
 * Public holidays that should not count as working days (ISO dates).
 *
 * Intentionally empty: the brief defines working days as Monday to Friday and
 * says to ignore public holidays, and no holiday calendar was supplied.
 * If a holiday calendar is needed later, add the dates here and every due date,
 * status and "working days late" count picks them up.
 */
export const HOLIDAYS: ReadonlySet<string> = new Set<string>();

/** Monday to Friday, excluding any configured holidays. */
export function isWorkingDay(iso: string, holidays: ReadonlySet<string> = HOLIDAYS): boolean {
  const day = weekday(iso);
  return day !== 0 && day !== 6 && !holidays.has(iso);
}

/**
 * The date `count` working days after `from`.
 * `from` itself is never counted, even when it is a working day.
 */
export function addWorkingDays(
  from: string,
  count: number,
  holidays: ReadonlySet<string> = HOLIDAYS,
): string {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError("count must be a non-negative whole number");
  }

  let cursor = from;
  let remaining = count;
  while (remaining > 0) {
    cursor = addDays(cursor, 1);
    if (isWorkingDay(cursor, holidays)) remaining -= 1;
  }
  return cursor;
}

/**
 * Signed number of working days between two dates.
 * Positive when `to` is later: counts working days d with from < d <= to.
 * Negative when `to` is earlier. Zero when equal.
 */
export function workingDaysBetween(
  from: string,
  to: string,
  holidays: ReadonlySet<string> = HOLIDAYS,
): number {
  if (from === to) return 0;

  const forward = from < to;
  const start = forward ? from : to;
  const end = forward ? to : from;

  let count = 0;
  let cursor = start;
  while (cursor < end) {
    cursor = addDays(cursor, 1);
    if (isWorkingDay(cursor, holidays)) count += 1;
  }
  return forward ? count : -count;
}

/**
 * Due date for an order received on `receivedOn`.
 * Day 1 is the first working day after the order was received; the due date is
 * Day `targetWorkingDays`.
 */
export function dueDateFrom(
  receivedOn: string,
  targetWorkingDays: number,
  holidays: ReadonlySet<string> = HOLIDAYS,
): string {
  return addWorkingDays(receivedOn, targetWorkingDays, holidays);
}
