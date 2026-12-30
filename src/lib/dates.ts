// Calendar-date helpers. Every date in PaperTrail is a plain ISO date string
// ("YYYY-MM-DD"). We convert to UTC only for arithmetic, so the server's
// timezone and daylight-saving changes can never shift a date.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  // Round-trip check rejects impossible dates such as 2027-02-30.
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function parseIsoDate(iso: string): Date {
  if (!isIsoDate(iso)) throw new Error(`Invalid ISO date: "${iso}"`);
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return formatIsoDate(new Date(parseIsoDate(iso).getTime() + days * DAY_MS));
}

/** 0 = Sunday, 1 = Monday, ... 6 = Saturday (UTC). */
export function weekday(iso: string): number {
  return parseIsoDate(iso).getUTCDay();
}
