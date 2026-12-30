import { isIsoDate } from "./dates";

/**
 * The one place to change "today".
 * Default is Monday 11 January 2027 so everyone compares like with like.
 * The APP_TODAY environment variable overrides it without touching code.
 */
export const DEFAULT_TODAY = "2027-01-11";

export function getToday(): string {
  const configured = process.env.APP_TODAY?.trim();
  const today = configured || DEFAULT_TODAY;
  if (!isIsoDate(today)) {
    throw new Error(`APP_TODAY must be a date in YYYY-MM-DD format (got "${today}").`);
  }
  return today;
}

/** The five forward stages, in order. */
export const STAGES = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
] as const;
export type Stage = (typeof STAGES)[number];

/** A sixth, temporary state: an order can be on hold from any stage except Delivered. */
export const ON_HOLD = "ON_HOLD" as const;
export const ORDER_STAGES = [...STAGES, ON_HOLD] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];

export function isStage(value: unknown): value is Stage {
  return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}

export function isOrderStage(value: unknown): value is OrderStage {
  return typeof value === "string" && (ORDER_STAGES as readonly string[]).includes(value);
}

export const SERVICE_CODES = ["POLICE_CERT", "APOSTILLE", "FINGERPRINT"] as const;
export type ServiceCode = (typeof SERVICE_CODES)[number];

export function isServiceCode(value: unknown): value is ServiceCode {
  return typeof value === "string" && (SERVICE_CODES as readonly string[]).includes(value);
}

/** Target completion time per service, counted in working days. */
export const SERVICES: Record<ServiceCode, { label: string; targetWorkingDays: number }> = {
  POLICE_CERT: { label: "Police certificate", targetWorkingDays: 10 },
  APOSTILLE: { label: "Apostille", targetWorkingDays: 7 },
  FINGERPRINT: { label: "Fingerprinting", targetWorkingDays: 3 },
};

export const STAGE_LABELS: Record<OrderStage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};
