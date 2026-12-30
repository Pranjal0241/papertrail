/**
 * Customer emails and order references are matched by people typing them, so
 * both are stored and compared in a normalised form.
 * The sample data has "Mei.Tanaka@Example.com " (mixed case, trailing space).
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeReference(reference: string): string {
  return reference.trim().toUpperCase();
}
