/**
 * offer-validity.ts — honest validity labels for offer cards.
 *
 * OWNER RULE (Dec 2026): an offer either shows its REAL end date or it is
 * genuinely year-round — never both. The old UI showed "13 days left" on a
 * card whose badge said "Year-round" (the seed's "Stay 3, Pay 2" stub date
 * 2026-12-31 collided with the countdown). Convention:
 *   - validUntil is a real date (< year 2099) → show "Valid till {date}".
 *   - validUntil missing/invalid/year 2099    → the offer is standing;
 *     show "Year-round" and never a countdown.
 */

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** Seed/DB convention for "no real end date": year 2099 placeholder. */
const NO_END_YEAR = 2099;

/** True when the offer has a REAL, displayable end date. */
export function offerHasRealEnd(validUntil: string | null | undefined): boolean {
  if (!validUntil) return false;
  const d = new Date(validUntil);
  return !Number.isNaN(d.getTime()) && d.getUTCFullYear() < NO_END_YEAR;
}

/** "31 Dec 2026" — UTC getters so server and client always agree (no
 *  hydration mismatch from ICU/timezone differences). */
export function formatOfferDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
