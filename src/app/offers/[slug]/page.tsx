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
    fallbackTitle: offer?.title || slug.split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" "),
    fallbackDescription:
      offer?.tagline || offer?.description || "Festival package details at RK Residency, Vrindavan.",
    fallbackImage: offer?.imageUrl || undefined,
  });
}

export default async function OfferDetailRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <OfferDetailPage slug={slug} />;
}
