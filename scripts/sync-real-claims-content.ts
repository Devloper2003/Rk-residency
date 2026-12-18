/**
 * sync-real-claims-content.ts — Dec 2026 SEO corrections from the owner:
 *   1. Title/description/hero repositioned: "heritage-luxury" →
 *      "family-friendly, peaceful stay"; "Heritage" and "on the Yamuna"
 *      removed from the site description.
 *   2. Room count = the REAL inventory (22 rooms: 12 Deluxe + 4 Suite +
 *      6 Triple Bedroom, live Room.totalCount) — the "35 rooms" claim is
 *      gone everywhere.
 *   3. Rating = the REAL Google Business Profile figures (4.8 · 974
 *      reviews, verified Dec 2026 via
 *      search.google.com/local/reviews?placeid=ChIJY0n_aQBvczkRbrKw5mX1bmA).
 *      The fabricated "4.9 · 1,240+ verified stays" and "48,000+ devotee
 *      stays" counters are replaced with these real figures.
 *   4. Prem Mandir distance = Google-Maps-measured (drive 12 min / 3.8 km,
 *      walk 27 min / 2.0 km) — the "0.8 km / 10 min walk" claim was wrong.
 *      site.config BUSINESS.distances now carries it; this script fixes the
 *      DB hero keys so the rendered copy matches.
 *
 * WHY: SiteContent rows OVERRIDE the code fallbacks at runtime. Without this
 * sync the public site keeps showing the old copy after hydration even
 * though the server HTML is correct.
 *
 * SAFE BY DESIGN: only the keys listed below are touched (update-in-place).
 * Nothing is deleted, no other row is modified. Idempotent — safe to re-run.
 *
 * RUN (owner, against production):
 *   DATABASE_URL="postgresql://…" bun run scripts/sync-real-claims-content.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

/** Hero slider JSON — images/headlines untouched, subheadlines de-heritaged.
 *  Slide 1 mirrors the new hero.subheadline; slide 3 drops the
 *  "Heritage luxury" phrase. Kept in ONE place so the JSON is exact. */
const HERO_SLIDES = [
  {
    image: "/uploads/rk-residency-vrindavan-cinematic-golden-hour-temple-bokeh.webp",
    headline_line1: "Where the spirit of Braj",
    headline_line2: "finds its rest",
    subheadline:
      "A family-friendly, peaceful stay 2.2 km from Banke Bihari Mandir & 1.6 km from ISKCON Vrindavan. Calm, dignified comfort for pilgrims, devotee families and cultural travellers.",
  },
  {
    image: "/uploads/bc1472b2bdcf41a1.webp",
    headline_line1: "Dawn on the Yamuna",
    headline_line2: "aarti at Keshi Ghat",
    subheadline:
      "Begin your day with the sound of temple bells and the scent of marigold. Private boat aarti arrangements available for our guests.",
  },
  {
    image: "/uploads/5b87a4725175feac.webp",
    headline_line1: "A Soul Immersed in the",
    headline_line2: "Spirit of Vrindavan.",
    subheadline:
      "Every room designed in collaboration with Braj artisans. Family-friendly comfort that feels like a well-kept Vrindavan home.",
  },
  {
    image: "/uploads/5da7e5a732c7d5e5.webp",
    headline_line1: "Satvik dining",
    headline_line2: "under the stars",
    subheadline:
      "RK Residency serves a satvik thali — no onion, no garlic, pure vegetarian prasad-grade food cooked in desi ghee.",
  },
];

/** Only REAL, verifiable figures: years from BUSINESS.establishedYear (2024),
 *  room count from the live Room.totalCount inventory (22), and the Google
 *  Business Profile aggregate (4.8 · 974, keep in sync with BUSINESS.rating). */
const ABOUT_STATS = JSON.stringify([
  { value: "2", suffix: " yrs", label: "Welcoming guests" },
  { value: "22", suffix: "", label: "Rooms & suites" },
  { value: "4.8", suffix: " ★", label: "Google rating" },
  { value: "974", suffix: "", label: "Google reviews" },
]);

const UPDATES: Record<string, string> = {
  // Owner: hero me "heritage-luxury" ki jagah "family-friendly, peaceful stay".
  // Stored with the REAL config figures (2.2 km Banke Bihari, 1.6 km ISKCON)
  // so no display-time regex is needed.
  "hero.subheadline":
    "A family-friendly, peaceful stay 2.2 km from Banke Bihari Mandir & 1.6 km from ISKCON Vrindavan. Calm, dignified comfort for pilgrims, devotee families and cultural travellers.",
  // Owner: "on the Yamuna" hatao — the hotel is in Kailash Nagar, not on the
  // riverfront; the badge now names the temples it is actually near.
  "hero.location_badge": "Vrindavan · Near Prem Mandir & ISKCON",
  // Owner: 4.9 / 1,240+ hata do, Google ka ASLI rating + review count dikhao
  // (Google review summary Dec 2026: 4.8 — 974 reviews).
  "hero.rating_text": "4.8 · 974 reviews on Google",
  // Testimonials header badge shows this value as "★★★★★ 4.9 / 5" — the old
  // fabricated 4.9 becomes the REAL Google aggregate.
  "testimonials.aggregate_rating": "4.8",
  // Dead rows today (no component reads them) but carried fabricated counts
  // ("840+", "400+ · Travellers' Choice 2025") — replaced with the real
  // figures from the two listings (Dec 2026).
  "testimonials.google_review_count": "974 reviews",
  "testimonials.tripadvisor_review_count": "5/5 · 7 reviews",
  // Hero slider: slide 1 carried the old "heritage-luxury residency" text and
  // slide 3 the "Heritage luxury" phrase — both replaced.
  "hero.slides": JSON.stringify(HERO_SLIDES),
  // Owner: 48,000+/35 counters hata do — only verifiable stats stay.
  "about.stats": ABOUT_STATS,
  // Owner: rooms ka ASLI count (22 — live DB inventory), "35 rooms" gaya.
  "about.body_p2":
    "Over the years we have grown to 22 rooms — clean, family-friendly rooms and suites in the Kailash Nagar area of Vrindavan, moments from the temple circuit. Every meal is cooked in our satvik kitchen; every member of our staff lives within walking distance of the property.",
};

async function main() {
  console.log("== sync-real-claims-content: start ==");
  let updated = 0;
  let created = 0;

  for (const [key, value] of Object.entries(UPDATES)) {
    const existing = await db.siteContent.findUnique({ where: { key } });
    if (existing) {
      if (existing.value === value) {
        console.log(`= ${key} already up to date`);
        continue;
      }
      await db.siteContent.update({ where: { key }, data: { value } });
      console.log(`✓ updated ${key}`);
      updated++;
    } else {
      await db.siteContent.create({
        data: {
          key,
          value,
          section: key.split(".")[0],
          type: "text",
          label: key,
        },
      });
      console.log(`+ created ${key}`);
      created++;
    }
  }

  console.log(`== done: ${updated} updated, ${created} created ==`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
