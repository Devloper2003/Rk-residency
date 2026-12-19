import { OfferDetailPage } from "@/components/rk/pages/OffersPages";
import { db } from "@/lib/db";
import { buildPageMetadata } from "@/lib/seo-manager";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Real offer data for unique OG tags per offer. Admin → SEO Manager
  // (pageKey "offer:<slug>") overrides these code defaults.
  const offer = await db.offer.findUnique({ where: { slug } });

  return buildPageMetadata({
    pageKey: `offer:${slug}`,
    path: `/offers/${slug}`,
    // Bare offer titles ("Stay 3, Pay 2 — Pilgrim Saver") are too short for
    // SERPs — append the brand + location so the fallback is 30–60 chars.
    fallbackTitle:
      offer?.title
        ? `${offer.title} | RK Residency Vrindavan`
        : slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") + " — Offer | RK Residency Vrindavan",
    fallbackDescription:
      offer?.tagline || offer?.description || "Festival package details at RK Residency, Vrindavan.",
    fallbackImage: offer?.imageUrl || undefined,
  });
}

export default async function OfferDetailRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <OfferDetailPage slug={slug} />;
}
