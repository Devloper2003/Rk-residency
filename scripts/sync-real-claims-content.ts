/**
 * sync-real-claims-content.ts — Dec 2026 SEO corrections from the owner
 * (v4):
 *   1. Title/description/hero repositioned: the old "A heritage-luxury
 *      residency …" line is replaced with the owner's VERBATIM string
 *      "A peaceful, family-friendly stay 1.6 km from ISKCON Vrindavan"
 *      (word order per owner; ISKCON figure = BUSINESS.distances.iskcon);
 *      "Heritage" and "on the Yamuna" removed from the site description.
 *   2. Hero H1 MATCHES the page title: "Hotel Near Prem Mandir & ISKCON,
 *      Vrindavan" (was the poetic "Where the spirit of Braj / finds its rest"
 *      stored in DB). The poetic line moves to hero.tagline (h2). Hero slides
 *      no longer rotate their own headlines, so the keyword H1 is stable.
 *   3. Room count = the REAL inventory (22 rooms: 12 Deluxe + 4 Suite +
 *      6 Triple Bedroom, live Room.totalCount) — the "35 rooms" claim is
 *      gone everywhere.
 *   4. Rating = the REAL Google Business Profile figures (4.8 · 974
 *      reviews, verified Dec 2026 via
 *      search.google.com/local/reviews?placeid=ChIJY0n_aQBvczkRbrKw5mX1bmA).
 *      The fabricated "4.9 · 1,240+ verified stays", "48,000+ devotee
 *      stays", "840+ Google reviews" and "400+ Tripadvisor reviews" counters
 *      are replaced with these real figures.
 *   5. "4 Temples within 1 km" (about.stats) — REMOVED. Only Shani Dev
 *      Mandir (0.2 km) is actually within 1 km; the "1 km" figure came from
 *      rounded OTA listings. Stats are verifiable-only now.
 *   6. Prem Mandir distance = Google-Maps-measured (drive 12 min / 3.8 km,
 *      walk 27 min / 2.0 km; re-cross-checked Dec 2026: straight-line 2.0 km,
 *      OSRM driving 3.3 km) — the old "0.8 km / 10 min walk" (code) and
 *      "2.3 km" (DB contact.nearby / experiences.items) were wrong. ALL
 *      distance rows now mirror site.config BUSINESS.distances exactly.
 *   7. Misc real-claims cleanup: "Trusted by Thousands"/"from 42 countries"
 *      stat card, "Heritage, never templated" value card, "heritage home"
 *      FAQ phrase, "began in 2014" (contradicts establishedYear 2024),
 *      "Manging Director" typo, heritage/Yamuna SEO keywords, and the
 *      SiteSettings meta_title ("Heritage Luxury Stay in Vrindavan") /
 *      site_tagline ("Luxury Stay in Vrindavan").
 *   8. (v4, Dec 2026 owner report) Trust-gap round 2:
 *      - hero.background_alt no longer carries "…near Banke Bihari Mandir…"
 *        (alt text = "RK Residency Vrindavan hotel in Kailash Nagar …").
 *      - "Shailedra" → "Shailendra" in about.closing_attribution and
 *        about.team (owner spelling correction).
 *      - Room tagline "Riverside devotional luxury" (imported from the old
 *        listing; the hotel is NOT on the riverfront) → "Peaceful,
 *        family-friendly comfort" on every Room row that carries it.
 *      - RATE FLOOR (owner: tariff starts ₹1,500): Room.basePrice and the
 *        active RatePlan double/single rates are raised to a ₹1,500 floor so
 *        the advertised "From ₹1,250" can never undercut what the booking
 *        engine actually charges. Adjust per-room rates in Admin → Rooms /
 *        Booking Engine if any category differs.
 *      - The "Stay 3, Pay 2 — Pilgrim Saver" offer (badge "Year-round") had
 *        the seed stub date 2026-12-31, so its card showed "13 days left"
 *        next to a "Year-round" badge. The stub date becomes the 2099
 *        "no real end date" placeholder (convention:
 *        src/lib/offer-validity.ts) → the card shows "Year-round".
 *
 * WHY: SiteContent rows OVERRIDE the code fallbacks at runtime. Without this
 * sync the public site keeps showing the old copy after hydration even
 * though the server HTML is correct.
 *
 * SAFE BY DESIGN: only the keys listed below are touched (update-in-place),
 * plus the narrowly-guarded Room/RatePlan/Offer data fixes above. Nothing is
 * deleted, no other row is modified. Idempotent — safe to re-run.
 *
 * RUN (owner, against production):
 *   DATABASE_URL="postgresql://…" bun run scripts/sync-real-claims-content.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

/** Hero slider JSON — headline fields REMOVED so the keyword H1
 *  ("Hotel Near Prem Mandir & ISKCON, Vrindavan") stays stable while slides
 *  rotate; only images + subheadlines differ per slide. Slide 1 carries the
 *  owner's verbatim hero line (v3). */
const HERO_SLIDES = [
  {
    image: "/uploads/rk-residency-vrindavan-cinematic-golden-hour-temple-bokeh.webp",
    subheadline:
      "A peaceful, family-friendly stay 1.6 km from ISKCON Vrindavan",
  },
  {
    image: "/uploads/bc1472b2bdcf41a1.webp",
    subheadline:
      "Begin your day with the sound of temple bells and the scent of marigold. Private boat aarti arrangements available for our guests.",
  },
  {
    image: "/uploads/5b87a4725175feac.webp",
    subheadline:
      "Every room designed in collaboration with Braj artisans. Family-friendly comfort that feels like a well-kept Vrindavan home.",
  },
  {
    image: "/uploads/5da7e5a732c7d5e5.webp",
    subheadline:
      "RK Residency serves a satvik thali — no onion, no garlic, pure vegetarian prasad-grade food cooked in desi ghee.",
  },
];

/** Only REAL, verifiable figures: years from BUSINESS.establishedYear (2024),
 *  room count from the live Room.totalCount inventory (22), and the Google
 *  Business Profile aggregate (4.8 · 974, keep in sync with BUSINESS.rating).
 *  The old row carried "35 Rooms & suites", "48,000+ Devotee stays" and the
 *  false "4 Temples within 1 km" — all removed. */
const ABOUT_STATS = JSON.stringify([
  { value: "2", suffix: " yrs", label: "Welcoming guests" },
  { value: "22", suffix: "", label: "Rooms & suites" },
  { value: "4.8", suffix: " ★", label: "Google rating" },
  { value: "974", suffix: "", label: "Google reviews" },
]);

/** Value cards — "Heritage, never templated" and "Spiritual luxury" carried
 *  the removed heritage-luxury positioning. Retitled to match the
 *  family-friendly, peaceful stay positioning; bodies unchanged. */
const ABOUT_VALUES = JSON.stringify([
  { icon: "HandHeart", title: "Atithi Devo Bhava", body: "A guest is a visiting deity. Every interaction — from check-in to turn-down — is conducted as a small act of devotion. We do not have 'customers'. We have guests." },
  { icon: "Sparkles", title: "Handcrafted, never templated", body: "Every detail — the hand-carved teak, the marigold garland, the brass diya — is original, designed in collaboration with Braj artisans. Nothing is sourced from a hotel-supply catalogue." },
  { icon: "Heart", title: "Peaceful, not ostentatious", body: "We invest in calm, not chrome. The deepest comfort we offer is the absence of frenzy — a quiet room, a slow aarti, a thali cooked with prayers." },
  { icon: "Award", title: "Genuine Braj roots", body: "We are not a hospitality company that came to Vrindavan. We are a Vrindavan family that learned hospitality. Our pandits, our chef, our concierge — all from Braj." },
]);

/** about.body_p1 stored "began as a small family guesthouse in 2014" — the
 *  family guesthouse story stays, the year aligns with establishedYear 2024
 *  (about.subtitle, the timeline and the "EST. 2024" badge all say 2024). */
const ABOUT_BODY_P1 =
  "RK Residency began as a small family guesthouse in 2024, when Shyam Khandelwal returned to his hometown of Vrindavan after two decades in hospitality abroad. The vision was simple: to offer visiting devotees a place that felt less like a hotel and more like a well-kept Braj home — where the morning begins with the sound of temple bells and the day ends with the scent of marigold.";

/** faq.items — patch ONLY the swimming-pool answer ("built as a heritage
 *  home" carried the removed heritage positioning); all other answers pass
 *  through untouched. */
function patchFaq(raw: string | null): string {
  const items = JSON.parse(raw || "[]") as { q?: string; a?: string; category?: string }[];
  return JSON.stringify(
    items.map((e) =>
      e.q === "Do you have a swimming pool?"
        ? {
            ...e,
            a: "No, we do not have a swimming pool — Braj tradition considers the Yamuna the sacred river for bathing, and we wanted RK Residency to stay a calm, family-friendly hotel rather than a resort. We do have a rooftop yoga pavilion and an ayurvedic massage room.",
          }
        : e
    )
  );
}

/** about.team — "Manging Director" typo → "Managing Director", and the
 *  owner's spelling correction "Shailedra" → "Shailendra" (name/bio). */
function patchTeam(raw: string | null): string {
  const items = JSON.parse(raw || "[]") as { name?: string; role?: string; bio?: string }[];
  return JSON.stringify(
    items.map((e) => ({
      ...e,
      name: e.name?.replace(/\bShailedra\b/g, "Shailendra") ?? e.name,
      role: e.role?.replace("Manging", "Managing").replace(/\bShailedra\b/g, "Shailendra") ?? e.role,
      bio: e.bio?.replace(/\bShailedra\b/g, "Shailendra") ?? e.bio,
    }))
  );
}

/** contact.nearby — dead row today (ContactPage builds from
 *  BUSINESS.distances), but it carried stale figures ("Prem Mandir 2.3 km",
 *  "Keshi Ghat 3.1 m") that would resurface if ever re-wired. Aligned to the
 *  single source of truth. Shape: time = walk, time2 = drive. */
const CONTACT_NEARBY = JSON.stringify([
  { name: "Banke Bihari Mandir", distance: "2.2 km", time: "25 min walk", time2: "8 min" },
  { name: "ISKCON Vrindavan", distance: "1.6 km", time: "20 min walk", time2: "6 min" },
  { name: "Prem Mandir", distance: "3.8 km", time: "27 min walk", time2: "12 min" },
  { name: "Keshi Ghat (Yamuna)", distance: "2.6 km", time: "32 min walk", time2: "9 min" },
  { name: "Mathura Junction", distance: "12 km", time: "30 min drive", time2: "30 min" },
  { name: "Agra Airport", distance: "63 km", time: "90 min drive", time2: "90 min" },
]);

/** experiences.items — the homepage section auto-normalizes distances from
 *  site.config at render, but the stored rows carried the old figures
 *  ("Prem Mandir 2.3 km / 32 min walk"). Aligned to the verified figures so
 *  the admin editor and the stored JSON agree with what renders. */
const EXPERIENCE_DISTANCES: [RegExp, string, string][] = [
  [/Banke Bihari/i, "2.2 km", "25 min"],
  [/ISKCON/i, "1.6 km", "20 min"],
  [/Prem Mandir/i, "3.8 km", "27 min"],
  [/Nidhivan/i, "2.5 km", "30 min"],
  [/Keshi Ghat/i, "2.6 km", "32 min"],
];
function patchExperiences(raw: string | null): string {
  const items = JSON.parse(raw || "[]") as { name?: string; distance?: string; walkTime?: string }[];
  return JSON.stringify(
    items.map((e) => {
      const hit = EXPERIENCE_DISTANCES.find(([re]) => re.test(e.name || ""));
      return hit ? { ...e, distance: hit[1], walkTime: hit[2] } : e;
    })
  );
}

/** seo.keywords.pages — "heritage hotel Vrindavan" and "hotel near Yamuna
 *  Vrindavan" carried the removed positioning. Swapped for keywords that
 *  match the new title. */
function patchSeoKeywords(raw: string | null): string {
  const obj = JSON.parse(raw || "{}") as Record<string, string>;
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(obj).map(([page, list]) => [
        page,
        list
          .replace(/heritage hotel Vrindavan/gi, "family friendly hotel Vrindavan")
          .replace(/hotel near Yamuna Vrindavan/gi, "hotel near Prem Mandir Vrindavan"),
      ])
    )
  );
}

/** String values are written as-is; functions receive the CURRENT DB value
 *  so JSON patches (faq/team/experiences/keywords) edit in place instead of
 *  wiping rows that were seeded by hand. */
type UpdateValue = string | ((current: string | null) => string);
const UPDATES: Record<string, UpdateValue> = {
  // ── Hero: H1 matches the page title ──────────────────────────────────────
  "hero.headline_line1": "Hotel Near Prem Mandir & ISKCON,",
  "hero.headline_line2": "Vrindavan",
  // The poetic line becomes the h2 subheading (Hero renders hero.tagline).
  "hero.tagline": "Where the spirit of Braj finds its rest",
  // Owner (v3, verbatim — do not reword): "A peaceful, family-friendly stay
  // 1.6 km from ISKCON Vrindavan". Figure mirrors BUSINESS.distances.iskcon
  // (Google-Maps-measured, 1.6 km) — update both together if it ever changes.
  // Render-time guard: copy-normalize HERO_SUBHEADLINE rewrites any leftover
  // "A heritage-luxury residency …" row to this exact string.
  "hero.subheadline":
    "A peaceful, family-friendly stay 1.6 km from ISKCON Vrindavan",
  // Owner: "on the Yamuna" hatao — the hotel is in Kailash Nagar, not on the
  // riverfront; the badge now names the temples it is actually near.
  "hero.location_badge": "Vrindavan · Near Prem Mandir & ISKCON",
  // (v4) Owner: hero image alt mein "near Banke Bihari Mandir" bach gaya tha —
  // alt text carries NO proximity claim; area name instead. Render-time guard:
  // copy-normalize heals the old phrase too.
  "hero.background_alt":
    "RK Residency Vrindavan hotel in Kailash Nagar — golden-hour temple skyline",
  // Owner: 4.9 / 1,240+ hata do, Google ka ASLI rating + review count dikhao
  // (Google review summary Dec 2026: 4.8 — 974 reviews).
  "hero.rating_text": "4.8 · 974 reviews on Google",
  // Hero slider: headline fields stripped (stable keyword H1), subheadlines
  // de-heritaged (slide 1 carried "heritage-luxury residency").
  "hero.slides": JSON.stringify(HERO_SLIDES),

  // ── About: verifiable figures only ───────────────────────────────────────
  // Owner: 48,000+/35/"4 Temples within 1 km" counters hatao — only
  // verifiable stats stay.
  "about.stats": ABOUT_STATS,
  // Owner: rooms ka ASLI count (22 — live DB inventory), "35 rooms" gaya.
  "about.body_p2":
    "Over the years we have grown to 22 rooms — clean, family-friendly rooms and suites in the Kailash Nagar area of Vrindavan, moments from the temple circuit. Every meal is cooked in our satvik kitchen; every member of our staff lives within walking distance of the property.",
  // "2014" contradicted establishedYear 2024 everywhere else.
  "about.body_p1": ABOUT_BODY_P1,
  // "Heritage, never templated" + "Spiritual luxury" → new positioning.
  "about.values": ABOUT_VALUES,
  // /about H1 keyword lines — DB row says "A heritage hotel in"; render-time
  // realDistanceCopy heals it, and this row update fixes it at the source.
  "about.title_line1": "A peaceful stay in",
  "about.title_line2": "holy Vrindavan",
  // "Heritage luxury room" alt text → plain, honest description.
  "about.image_alt": "Clean, family-friendly room at RK Residency Vrindavan",
  // (v4) Owner spelling correction: closing attribution heals any stored
  // "Shailedra" → "Shailendra"; missing row is created with the correct form.
  "about.closing_attribution": (current) =>
    (current || "— Shailendra Singh, Founder").replace(/\bShailedra\b/g, "Shailendra"),
  // Dead rows but they carried "Trusted by Thousands" / "from 42 countries"
  // — replaced with honest copy in case the card is ever re-enabled.
  "about.stat_card_title": "A peaceful family stay",
  "about.stat_card_sub": "in the heart of Vrindavan",
  "about.team": patchTeam,

  // ── Testimonials: real listing figures ───────────────────────────────────
  // Testimonials header badge shows this value as "★★★★★ 4.9 / 5" — the old
  // fabricated 4.9 becomes the REAL Google aggregate.
  "testimonials.aggregate_rating": "4.8",
  // Dead rows today (no component reads them) but carried fabricated counts
  // ("840+", "400+ · Travellers' Choice 2025") — replaced with the real
  // figures from the two listings (Dec 2026).
  "testimonials.google_review_count": "974 reviews",
  "testimonials.tripadvisor_review_count": "5/5 · 7 reviews",

  // ── Distances: ONE source of truth (site.config BUSINESS.distances) ──────
  "contact.nearby": CONTACT_NEARBY,
  "experiences.items": patchExperiences,

  // ── FAQ: de-heritage the one bad answer ──────────────────────────────────
  "faq.items": patchFaq,

  // ── SEO keywords: heritage/Yamuna out, positioning keywords in ───────────
  "seo.keywords.pages": patchSeoKeywords,
};

/** SiteSettings rows (admin Settings tab). meta_title still said
 *  "Heritage Luxury Stay in Vrindavan" and site_tagline "Luxury Stay in
 *  Vrindavan" — aligned with the owner's title directive. No component
 *  renders these today, but they are owner-visible in the admin. */
const SETTING_UPDATES: Record<string, { value: string; label: string; category: string }> = {
  meta_title: {
    value: "Hotel near Prem Mandir & ISKCON, Vrindavan | RK Residency",
    label: "Default meta title",
    category: "seo",
  },
  site_tagline: {
    value: "Family-friendly stay in Vrindavan",
    label: "Site tagline / subtitle",
    category: "general",
  },
};

async function main() {
  console.log("== sync-real-claims-content (v4): start ==");
  let updated = 0;
  let created = 0;

  for (const [key, value] of Object.entries(UPDATES)) {
    const existing = await db.siteContent.findUnique({ where: { key } });
    const resolved = typeof value === "function" ? value(existing?.value ?? null) : value;
    if (existing) {
      if (existing.value === resolved) {
        console.log(`= ${key} already up to date`);
        continue;
      }
      await db.siteContent.update({ where: { key }, data: { value: resolved } });
      console.log(`✓ updated ${key}`);
      updated++;
    } else {
      await db.siteContent.create({
        data: {
          key,
          value: resolved,
          section: key.split(".")[0],
          type: "text",
          label: key,
        },
      });
      console.log(`+ created ${key}`);
      created++;
    }
  }

  for (const [key, v] of Object.entries(SETTING_UPDATES)) {
    const existing = await db.siteSetting.findUnique({ where: { key } });
    if (existing) {
      if (existing.value === v.value) {
        console.log(`= setting ${key} already up to date`);
        continue;
      }
      await db.siteSetting.update({ where: { key }, data: { value: v.value } });
      console.log(`✓ updated setting ${key}`);
      updated++;
    } else {
      await db.siteSetting.create({
        data: { key, value: v.value, label: v.label, category: v.category },
      });
      console.log(`+ created setting ${key}`);
      created++;
    }
  }

  // ── (v4) Room / RatePlan / Offer data fixes ──────────────────────────────
  // 1. "Riverside devotional luxury" tagline (imported from the old listing;
  //    the hotel is in Kailash Nagar, NOT on the riverfront). Narrow guard:
  //    only rows that still carry the exact old tagline are touched.
  const taglineFix = await db.room.updateMany({
    where: { tagline: "Riverside devotional luxury" },
    data: { tagline: "Peaceful, family-friendly comfort" },
  });
  if (taglineFix.count) {
    console.log(`✓ room tagline fixed on ${taglineFix.count} room(s)`);
    updated++;
  } else {
    console.log("= room tagline already clean");
  }

  // 2. RATE FLOOR (owner: tariff starts ₹1,500 — the advertised "From
  //    ₹1,250" undercut what booking actually charged → guest mismatch).
  const ROOM_RATE_FLOOR = 1500;
  const roomPriceFix = await db.room.updateMany({
    where: { basePrice: { lt: ROOM_RATE_FLOOR } },
    data: { basePrice: ROOM_RATE_FLOOR },
  });
  if (roomPriceFix.count) {
    console.log(`✓ room basePrice raised to ₹${ROOM_RATE_FLOOR} floor on ${roomPriceFix.count} room(s)`);
    updated++;
  } else {
    console.log(`= room basePrice already ≥ ₹${ROOM_RATE_FLOOR}`);
  }

  // 3. Active rate plans below the floor — the booking engine charges THESE,
  //    so a ₹1,250 plan would still sell below the advertised tariff.
  //    priceSingle is only touched when it is a real (>0), sub-floor rate.
  const plansBelowFloor = await db.ratePlan.findMany({
    where: { isActive: true, OR: [{ pricePerNight: { lt: ROOM_RATE_FLOOR } }, { priceSingle: { gt: 0, lt: ROOM_RATE_FLOOR } }] },
  });
  for (const p of plansBelowFloor) {
    const data: { pricePerNight?: number; priceSingle?: number } = {};
    if (p.pricePerNight < ROOM_RATE_FLOOR) data.pricePerNight = ROOM_RATE_FLOOR;
    if (p.priceSingle != null && p.priceSingle > 0 && p.priceSingle < ROOM_RATE_FLOOR) {
      data.priceSingle = ROOM_RATE_FLOOR;
    }
    await db.ratePlan.update({ where: { id: p.id }, data });
    console.log(`✓ rate plan "${p.code || p.name}" (${p.id}) raised to ₹${ROOM_RATE_FLOOR} floor`);
    updated++;
  }
  if (!plansBelowFloor.length) console.log(`= rate plans already ≥ ₹${ROOM_RATE_FLOOR}`);

  // 4. "Stay 3, Pay 2 — Pilgrim Saver" is a STANDING year-round offer
  //    (badge "Year-round"). The seed stub date 2026-12-31 made its card
  //    show "13 days left" next to that badge — the exact contradiction the
  //    owner flagged. Stub date → the 2099 "no real end date" placeholder.
  //    Narrow guard: only this slug, only while it still carries the stub.
  const pilgrimOffer = await db.offer.findFirst({
    where: { slug: "stay-3-pay-2-pilgrim", badge: "Year-round", validUntil: { lt: new Date("2099-01-01") } },
  });
  if (pilgrimOffer) {
    await db.offer.update({ where: { id: pilgrimOffer.id }, data: { validUntil: new Date("2099-12-31") } });
    console.log(`✓ offer "stay-3-pay-2-pilgrim" set to true Year-round (2099 placeholder)`);
    updated++;
  } else {
    console.log("= pilgrim-saver offer already year-round or absent");
  }

  console.log(`== done: ${updated} updated, ${created} created ==`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
