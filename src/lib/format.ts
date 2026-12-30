import { parseIsoDate } from "./dates";
import type { OrderStatus } from "./orders";

// Fixed English date formatting so the server and the browser always render
// the same string (no locale or timezone surprises on hydration).

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Mon 11 Jan 2027" */
export function formatDate(iso: string): string {
  const date = parseIsoDate(iso);
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** "11 Jan 2027" */
export function formatDateShort(iso: string): string {
  const date = parseIsoDate(iso);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** "Mon 11 Jan" */
export function formatDateDay(iso: string): string {
  const date = parseIsoDate(iso);
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "1 working day", "3 working days" */
export function workingDaysPhrase(count: number): string {
  const abs = Math.abs(count);
  return `${abs} working ${abs === 1 ? "day" : "days"}`;
}

/** "2 working days late", "Due today", "Due in 1 working day"; null once delivered. */
export function describeDueDelta(workingDaysToDue: number, status: OrderStatus): string | null {
  if (status === "DELIVERED") return null;
  if (workingDaysToDue < 0) return `${workingDaysPhrase(workingDaysToDue)} late`;
  if (workingDaysToDue === 0) return "Due today";
  return `Due in ${workingDaysPhrase(workingDaysToDue)}`;
}
