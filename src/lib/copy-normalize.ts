/**
 * copy-normalize.ts — display-time guard against vague proximity claims.
 *
 * WHY THIS EXISTS
 *   Marketing copy like "steps from Banke Bihari Mandir" or "minutes from
 *   ISKCON" is stored in admin-authored content (DB SiteContent rows and
 *   room taglines imported from the old listing). The owner's standing
 *   rule: NO vague distance claims anywhere — only the REAL, Google-Maps-
 *   verified figures from site.config BUSINESS.distances (the single
 *   source of truth already used by the homepage "Distances from RK
 *   Residency" section).
 *
 *   It also de-positions the removed heritage-luxury / on-the-Yamuna / 4.9
 *   · 1,240+ claims still stored in DB rows (owner directive Dec 2026),
 *   rewriting them to the verbatim owner-approved copy above.
 *
 *   Like fixCopyTypos (room-display.ts), the DB keeps the original text;
 *   the site renders the corrected wording. The matching DB rows can be
 *   corrected at the source any time via
 *   scripts/sync-real-claims-content.ts (needs DATABASE_URL).
 */
import { BUSINESS } from "./site.config";

const D = BUSINESS.distances;

/** Verified figures, rendered exactly like the DistancesSection quotes them. */
export const BANKE_BIHARI_DISTANCE = `${D.bankeBihari.km} km from Banke Bihari Mandir`;
export const ISKCON_DISTANCE = `${D.iskcon.km} km from ISKCON Vrindavan`;

/** Owner-dictated hero line (Dec 2026, VERBATIM — do not reword): replaces
 *  every stored "A heritage-luxury residency …" variant at render time. The
 *  ISKCON figure comes from BUSINESS.distances.iskcon (Google-Maps-measured,
 *  currently 1.6 km). */
export const HERO_SUBHEADLINE = `A peaceful, family-friendly stay ${D.iskcon.km} km from ISKCON Vrindavan`;

/** Owner rule (Dec 2026): the hotel is in Kailash Nagar, not on the riverfront
 *  — the stored "On the banks of the Yamuna" badge becomes this instead. */
export const HERO_LOCATION_BADGE = "Vrindavan · Near Prem Mandir & ISKCON";

const RULES: [RegExp, string][] = [
  [
    // hero.headline_line1 DB row still holds the poetic line → the keyword H1
    // that matches the page title (owner rule: hero H1 = title). EXACT match
    // only — the longer poetic hero.tagline ("Where the spirit of Braj finds
    // its rest") must keep rendering as the h2.
    /^Where the spirit of Braj$/i,
    "Hotel Near Prem Mandir & ISKCON,",
  ],
  [
    // hero.headline_line2 DB row → completes the keyword H1.
    /^finds its rest\.?$/i,
    "Vrindavan",
  ],
  [
    // about.title_line1 DB row ("A heritage hotel in") → de-heritaged form
    // matching the seeds/fallbacks on /about.
    /^A heritage hotel in$/i,
    "A peaceful stay in",
  ],
  [
    // The DB row's ACTUAL stored value (live-audited Dec 2026): "A divine
    //  home on the" + line2 "Braj bhoomi" — same de-heritaged canonicals.
    /^A divine\s+home on the\.?$/i,
    "A peaceful stay in",
  ],
  [
    // about.title_line2 DB row → completes the de-heritaged /about H1.
    /^Braj bhoomi\.?$/i,
    "holy Vrindavan",
  ],
  [
    // testimonials.aggregate_rating DB row ("4.9") → the REAL Google
    // aggregate, so the badge never contradicts hero rating/JSON-LD.
    /^4\.9\.?$/,
    BUSINESS.rating.value,
  ],
  [
    // Admin → Content DB row still holds the old positioning ("A heritage-
    // luxury residency minutes/steps from …"). Replaced WHOLESALE with the
    // owner's exact line — no fragment of the old positioning survives.
    /^A heritage-luxury residency\b[\s\S]*$/i,
    HERO_SUBHEADLINE,
  ],
  [
    // hero.location_badge DB row stored "On the banks of the Yamuna" → the
    // honest, temple-anchored badge. (Runs BEFORE the generic removal rule.)
    /^On the banks of the Yamuna\.?$/i,
    HERO_LOCATION_BADGE,
  ],
  [
    // The DB row's ACTUAL stored value carries a "Vrindavan · " prefix —
    // same canonical badge either way.
    /^Vrindavan\s*·\s*On the banks of the Yamuna\.?$/i,
    HERO_LOCATION_BADGE,
  ],
  [
    // Any other positional "on the banks of the Yamuna" claim → removed,
    // INCLUDING a preceding "· " separator so no dangling "… ·" remains.
    // (Does not touch legitimate river copy like "ghat on the Yamuna".)
    /\s*·\s*On the banks of the Yamuna\.?|\bOn the banks of the Yamuna\b\.?/gi,
    "",
  ],
  [
    // Fabricated hero rating line ("4.9 · 1,240+ verified stays") → the REAL
    // Google Business Profile figures (BUSINESS.rating: 4.8 · 974), so the
    // hero always matches the aggregate shown elsewhere on the site.
    /\b4\.9\s*·\s*1,240\+.*$/i,
    `${BUSINESS.rating.value} · ${BUSINESS.rating.count} reviews on Google`,
  ],
  // Hero subheadline stored in Admin → Content ("…residency steps from
  // Banke Bihari Mandir & ISKCON Vrindavan…") and its older code-default
  // variant ("…minutes from…") both become the verified figures.
  [
    /\b(?:steps|minutes?|a stone'?s throw)\s+from\s+Banke Bihari Mandir\s*(?:&|and)\s*ISKCON(?: Vrindavan)?\b/gi,
    `${BANKE_BIHARI_DISTANCE} & ${ISKCON_DISTANCE}`,
  ],
  // Room tagline imported from the listing ("Quiet comfort, steps from
  // the temple") — positional wording, no fake proximity number.
  [/\bsteps from the temple\b/gi, "in the heart of Vrindavan"],
  [/\bminutes? from the temple\b/gi, "near the temple"],
  // Catch-all for any other "steps from X" leftover → honest "near X".
  [/\bsteps from\b/gi, "near"],
  // Room tagline imported from the old listing ("Riverside devotional
  // luxury") — the hotel is in Kailash Nagar, NOT on the riverfront.
  // Render-time heal; the source row is fixed by
  // scripts/sync-real-claims-content.ts (v4 room-tagline update).
  [/\bRiverside devotional luxury\b/gi, "Peaceful, family-friendly comfort"],
  // Owner name spelling (Dec 2026): "Shailedra" → "Shailendra" wherever an
  // old DB row still carries it (about.closing_attribution, about.team).
  [/\bShailedra\b/gi, "Shailendra"],
  // Old /about image alt ("Heritage luxury room") — heritage positioning
  // was removed; alt text becomes a plain, honest description.
  [/\bHeritage luxury room\b/gi, "Family-friendly room"],
  // Old hero background alt ("…hotel near Banke Bihari Mandir…") — alt text
  // must not re-add a proximity claim; the hotel is identified by its area.
  [
    /\bRK Residency Vrindavan hotel near Banke Bihari Mandir\b/gi,
    "RK Residency Vrindavan hotel in Kailash Nagar",
  ],
];

/**
 * Replace vague proximity claims with the verified distances from
 * site.config. Safe to run on already-correct text (idempotent).
 */
export function realDistanceCopy(text: string | null | undefined): string {
  let out = text || "";
  for (const [re, fix] of RULES) out = out.replace(re, fix);
  return out;
}

/**
 * healStatsRow — the DB about.stats row still carries the fabricated counters
 * (35 rooms, "48,000+ devotee guests", "4 Temples within 1 km"). If the stored
 * row contains ANY of them, discard it wholesale and render the component's
 * verifiable stats instead (years from establishedYear, rooms from the live
 * Room.totalCount inventory, walk time from site.config). A cleaned DB row
 * (written by scripts/sync-real-claims-content.ts) passes through untouched,
 * so owner-curated real stats keep working.
 */
export function healStatsRow<T>(dbStats: T[], fallback: T[]): T[] {
  const fabricated = /48,?000|temples within|42 countries|trusted by thousands/i;
  for (const entry of dbStats) {
    if (fabricated.test(JSON.stringify(entry))) return fallback;
  }
  return dbStats.length > 0 ? dbStats : fallback;
}
