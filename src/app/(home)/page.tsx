import { HomeClient } from "@/components/rk/HomeClient";
import { db } from "@/lib/db";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";

import { FAQS } from "@/lib/faq-data";
import { faqJsonLd, hotelJsonLd, organizationJsonLd, webSiteJsonLd } from "@/lib/schema-org";
import { publicPostWhere } from "@/lib/blog-utils";
import { getGoogleReviews } from "@/lib/google-reviews";
import { ensureRealReviews } from "@/lib/reviews-import";
import { getSeoKeywords } from "@/lib/seo-keywords.server";
import { BUSINESS } from "@/lib/site.config";
import { getSchemaToggles } from "@/lib/seo-manager";

export const dynamic = "force-dynamic";

const pageTitle = "Hotel near Prem Mandir & ISKCON, Vrindavan | RK Residency";
const pageDescription =
  "Clean, family-friendly rooms near Prem Mandir & ISKCON Vrindavan. Satvik breakfast, serene AC rooms, honest direct-booking rates in Kailash Nagar, Vrindavan.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "home",
    path: "/",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/hero-vrindavan.webp",
  });
}

export default async function HomeRoute() {
  // One-time swap of the fabricated demo reviews for the owner's REAL
  // Google reviews (no-op after the first successful run). Best-effort —
  // never blocks rendering.
  await ensureRealReviews();
  // SSR: the first three rooms (hero-adjacent section) are fetched on the
  // server so room names, taglines and prices are in the initial HTML.
  const rooms = await db.room.findMany({ orderBy: [{ sortOrder: "asc" }] });
  // Homepage latest-posts section (Task 8): the 3 newest live stories,
  // revalidated whenever a post is published (blog-publish.ts).
  const latestPosts = await db.blogPost.findMany({
    where: publicPostWhere(),
    orderBy: [{ publishedAt: "desc" }],
    take: 3,
    select: { id: true, slug: true, title: true, excerpt: true, imageUrl: true, category: true, readingMins: true },
  });
  // SSR: approved guest reviews are fetched on the server and passed down to
  // <Testimonials>, so every review card is in the initial HTML instead of
  // appearing only after a client-side /api/reviews fetch. Same query as the
  // API route (approved only, newest first) so both paths stay identical.
  const reviews = await db.review.findMany({
    where: { approved: true },
    orderBy: [{ createdAt: "desc" }],
  });
  // LIVE Google Business Profile data via the Places API (cached 24h).
  // Returns null when GOOGLE_PLACES_API_KEY / Place ID are not configured —
  // the site then falls back to DB reviews only. Nothing invented, ever.
  const googleData = await getGoogleReviews();
  // Admin-managed primary SEO keywords for the HOMEPAGE — the same list the
  // <meta name="keywords"> tag renders here, kept in sync inside the Hotel
  // JSON-LD too (page set for "/" → global admin list → code defaults).
  const { keywords: seoKeywords } = await getSeoKeywords("/");
  // SSR offers (audit H5/C2): live, non-expired offers go straight into the
  // initial HTML — the old client-only fetch left the section empty for
  // crawlers and made data "appear/disappear" between scans.
  const offers = await db.offer.findMany({
    where: { validUntil: { gte: new Date() } },
    orderBy: [{ featured: "desc" }, { validFrom: "asc" }],
  });
  // Schema Management — Admin → SEO Manager → Schema toggles each JSON-LD
  // block on/off (all default ON; missing rows change nothing).
  const toggles = await getSchemaToggles();
  return (
    <>
      {/* Structured data — server-rendered into the initial HTML. Built from
          site.config + live room prices; never contains invented business data. */}
      {toggles.schema_hotel_enabled && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(hotelJsonLd({
            rooms,
            rating: googleData?.rating && googleData.count
              ? { value: googleData.rating, count: googleData.count }
              // Verified Google Business Profile figures (site.config) — the
              // AggregateRating in schema always matches what the hero shows.
              : BUSINESS.rating.value && BUSINESS.rating.count
                ? { value: BUSINESS.rating.value, count: BUSINESS.rating.count }
                : undefined,
            keywords: seoKeywords,
          })) }}
        />
      )}
      {toggles.schema_organization_enabled && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd()) }}
        />
      )}
      {toggles.schema_website_enabled && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(webSiteJsonLd()) }}
        />
      )}
      {/* FAQPage built from the SAME data the FAQ section renders. */}
      {toggles.schema_faq_enabled && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(FAQS)) }}
        />
      )}
      <HomeClient
        initialRooms={rooms}
        initialLatestPosts={latestPosts}
        initialReviews={reviews}
        googleData={googleData}
        initialOffers={offers.map((o) => ({
          ...o,
          validFrom: o.validFrom.toISOString(),
          validUntil: o.validUntil.toISOString(),
        }))}
      />
    </>
  );
}
