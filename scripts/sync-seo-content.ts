/**
 * sync-seo-content.ts — aligns admin-editable site content with the SEO copy
 * changes in the code (H1s, address, founding year, breakfast note, hero
 * subheadline, map embed).
 *
 * WHY: SiteContent rows OVERRIDE the code fallbacks at runtime. Without this
 * sync the public site keeps showing the old copy after hydration even
 * though the server HTML is correct.
 *
 * SAFE BY DESIGN: only the keys listed below are touched (update-in-place).
 * Nothing is deleted, no other row is modified. Idempotent — safe to re-run.
 *
 * REAL-CLAIMS ALIGNMENT (Dec 2026, owner directive): the values below mirror
 * scripts/sync-real-claims-content.ts (v3 — the canonical owner-directed
 * sync). The old heritage-luxury / on-the-Yamuna / 35-rooms / 48,000+ copy
 * this file used to write has been REPLACED, so a late run of this script
 * can never re-introduce the removed positioning into the DB.
 *
 * RUN (owner, against production):
 *   DATABASE_URL="postgresql://…" bun run scripts/sync-seo-content.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const UPDATES: Record<string, string> = {
  // Task 1 — homepage H1 carries the primary keyword; matches the page title
  // (real-claims canon, see sync-real-claims-content.ts).
  "hero.headline_line1": "Hotel Near Prem Mandir & ISKCON,",
  "hero.headline_line2": "Vrindavan",
  "hero.tagline": "Where the spirit of Braj finds its rest",
  // Owner verbatim (Dec 2026) — no more "steps from" or heritage-luxury claims.
  "hero.subheadline":
    "A peaceful, family-friendly stay 1.6 km from ISKCON Vrindavan",
  // /about h1 keyword forms — de-heritaged to match the seeds/fallbacks.
  "about.title_line1": "A peaceful stay in",
  "about.title_line2": "holy Vrindavan",
  // Task 7 — one founding year everywhere.
  "about.image_caption_label": "Heart of Vrindavan · Since 2024", // TODO: keep in sync with BUSINESS.establishedYear
  "about.stat_card_label": "Since 2024", // TODO: keep in sync with BUSINESS.establishedYear
  "footer.description":
    "Established in 2024, RK Residency is a peaceful retreat in the sacred heart of Vrindavan, where faith, comfort, and heartfelt hospitality come together to create unforgettable stays.", // TODO: keep in sync with BUSINESS.establishedYear
  // Task 6 — one address everywhere (Kailash Nagar).
  "contact.address_line1": "RK Residency, Kailash Nagar",
  "contact.address_full": "RK Residency, Kailash Nagar, Vrindavan, Mathura, UP 281121",
  // Real-claims canon (owner): verifiable stats only — real room inventory
  // (22) and the REAL Google figures (4.8 · 974). The old 35/48,000+/
  // "4 Temples within 1 km" counters are gone; shape matches About.tsx
  // ({ value, suffix, label }).
  "about.stats": JSON.stringify([
    { value: "2", suffix: " yrs", label: "Welcoming guests" },
    { value: "22", suffix: "", label: "Rooms & suites" },
    { value: "4.8", suffix: " ★", label: "Google rating" },
    { value: "974", suffix: "", label: "Google reviews" },
  ]),
  // Task 10 — Google Maps embed replaces the OpenStreetMap iframe.
  "contact.map_embed_url":
    "https://www.google.com/maps?q=RK%20Residency%2C%20Kailash%20Nagar%2C%20Vrindavan%2C%20Mathura%2C%20UP%20281121&output=embed", // TODO: replace q= with the exact Google Maps place
};

async function main() {
  console.log("== sync-seo-content: start ==");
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
