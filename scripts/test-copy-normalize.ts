/**
 * test-copy-normalize.ts — offline verification of the render-time real-claims
 * rules (no DB needed). Run: bun scripts/test-copy-normalize.ts  (or: npx tsx …)
 *
 * Covers the owner directives of Dec 2026:
 *   - "A heritage-luxury residency …" → verbatim owner hero line
 *   - "On the banks of the Yamuna" badge → temple-anchored badge
 *   - "4.9 · 1,240+ verified stays" → real Google figures from site.config
 *   - regression: room taglines and legitimate river copy stay intact
 */
import { realDistanceCopy, HERO_SUBHEADLINE, HERO_LOCATION_BADGE } from "../src/lib/copy-normalize";
import { BUSINESS } from "../src/lib/site.config";

let pass = 0;
let fail = 0;

function check(name: string, input: string, expected: string) {
  const out = realDistanceCopy(input);
  if (out === expected) {
    pass++;
    console.log(`PASS  ${name}`);
  } else {
    fail++;
    console.log(`FAIL  ${name}\n  in : ${input}\n  exp: ${expected}\n  got: ${out}`);
  }
}

// 1. The exact string the LIVE DB hero.subheadline row holds today.
check(
  "DB heritage-luxury subheadline → owner verbatim line",
  "A heritage-luxury residency minutes from Banke Bihari Mandir & ISKCON Vrindavan. Calm, dignified comfort for pilgrims, devotee families and cultural travellers.",
  HERO_SUBHEADLINE
);
if (HERO_SUBHEADLINE !== "A peaceful, family-friendly stay 1.6 km from ISKCON Vrindavan") {
  fail++;
  console.log(`FAIL  HERO_SUBHEADLINE is not the owner's verbatim line: ${HERO_SUBHEADLINE}`);
} else {
  pass++;
  console.log("PASS  HERO_SUBHEADLINE === owner's verbatim line");
}
check(
  "DB heritage-luxury variant with 'steps from'",
  "A heritage-luxury residency steps from Banke Bihari Mandir & ISKCON Vrindavan.",
  HERO_SUBHEADLINE
);

// 2. Badge.
check(
  "DB 'On the banks of the Yamuna' badge → temple badge",
  "On the banks of the Yamuna",
  HERO_LOCATION_BADGE
);
check(
  "DB badge with real prefix 'Vrindavan · On the banks of the Yamuna' → temple badge",
  "Vrindavan · On the banks of the Yamuna",
  HERO_LOCATION_BADGE
);

// 3. Rating line → real Google figures.
check(
  "DB fabricated rating → real Google rating",
  "4.9 · 1,240+ verified stays",
  `${BUSINESS.rating.value} · ${BUSINESS.rating.count} reviews on Google`
);
if (BUSINESS.rating.value !== "4.8" || BUSINESS.rating.count !== "974") {
  fail++;
  console.log(`FAIL  BUSINESS.rating drifted from the verified Google figures: ${BUSINESS.rating.value} · ${BUSINESS.rating.count}`);
} else {
  pass++;
  console.log("PASS  BUSINESS.rating === 4.8 · 974 (verified Dec 2026)");
}

// 4. Regression: already-clean copy is untouched (idempotent).
check(
  "clean v3 hero line passes through unchanged",
  HERO_SUBHEADLINE,
  HERO_SUBHEADLINE
);
check(
  "clean badge passes through unchanged",
  HERO_LOCATION_BADGE,
  HERO_LOCATION_BADGE
);

// 5. Regression: old vague-distance rules still work.
check(
  "room tagline 'steps from the temple' still normalized",
  "Quiet comfort, steps from the temple",
  "Quiet comfort, in the heart of Vrindavan"
);
check(
  "old code-default 'minutes from' variant still normalized",
  "A cosy stay minutes from Banke Bihari Mandir & ISKCON Vrindavan.",
  `A cosy stay ${BUSINESS.distances.bankeBihari.km} km from Banke Bihari Mandir & ${BUSINESS.distances.iskcon.km} km from ISKCON Vrindavan.`
);

// 6. Regression: legitimate river copy about Keshi Ghat is NOT corrupted.
check(
  "'ghat on the Yamuna' (experiences copy) untouched",
  "Most important bathing ghat on the Yamuna in Vrindavan",
  "Most important bathing ghat on the Yamuna in Vrindavan"
);

// 7. H1 rows: poetic DB override → keyword H1 matching the page title.
check(
  "hero.headline_line1 poetic row → keyword line",
  "Where the spirit of Braj",
  "Hotel Near Prem Mandir & ISKCON,"
);
check(
  "hero.headline_line2 poetic row → 'Vrindavan'",
  "finds its rest",
  "Vrindavan"
);
// 7a. The poetic line AS THE TAGLINE (h2) must keep rendering untouched.
check(
  "hero.tagline poetic line untouched (exact-match anchors only)",
  "Where the spirit of Braj finds its rest",
  "Where the spirit of Braj finds its rest"
);

// 8. /about H1 row heal.
check(
  "about.title_line1 'A heritage hotel in' → 'A peaceful stay in'",
  "A heritage hotel in",
  "A peaceful stay in"
);
check(
  "about.title_line1 ACTUAL DB value 'A divine  home on the' → 'A peaceful stay in'",
  "A divine  home on the",
  "A peaceful stay in"
);
check(
  "about.title_line2 'Braj bhoomi' → 'holy Vrindavan'",
  "Braj bhoomi",
  "holy Vrindavan"
);

// 9. Testimonials aggregate badge heal.
check(
  "testimonials.aggregate_rating '4.9' → BUSINESS.rating.value",
  "4.9",
  BUSINESS.rating.value
);

// 10. healStatsRow — fabricated DB row discarded, verifiable fallback wins.
import { healStatsRow } from "../src/lib/copy-normalize";
const fabricatedRow = JSON.parse(
  JSON.stringify([
    { end: 2, suffix: "", label: "Years of Braj hospitality" },
    { end: 35, suffix: "", label: "Rooms, suites" },
    { end: 48000, suffix: "+", label: "Devotee guests hosted" },
    { end: 6, suffix: "", label: "4 Temples within 1 km" },
  ])
);
const verifiableFallback = [
  { end: 2, suffix: "", label: "Years of Braj hospitality" },
  { end: 22, suffix: "", label: "Rooms & suites" },
];
const healed = healStatsRow(fabricatedRow, verifiableFallback);
if (healed === verifiableFallback && healed[1].end === 22) {
  pass++;
  console.log("PASS  fabricated about.stats row → verifiable fallback");
} else {
  fail++;
  console.log("FAIL  fabricated about.stats row not discarded");
}
const canonicalRow = JSON.parse(JSON.stringify([
  { value: "2", suffix: " yrs", label: "Welcoming guests" },
  { value: "22", suffix: "", label: "Rooms & suites" },
  { value: "4.8", suffix: " ★", label: "Google rating" },
  { value: "974", suffix: "", label: "Google reviews" },
]));
if (healStatsRow(canonicalRow, verifiableFallback) === canonicalRow) {
  pass++;
  console.log("PASS  cleaned canonical stats row passes through untouched");
} else {
  fail++;
  console.log("FAIL  canonical stats row wrongly discarded");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
