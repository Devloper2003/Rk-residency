import { ExperienceDetailPage } from "@/components/rk/pages/ExperiencesPages";
import { EXPERIENCES } from "@/lib/experiences-data";
import { buildPageMetadata } from "@/lib/seo-manager";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Real experience data for unique OG tags per experience. Admin → SEO
  // Manager (pageKey "experience:<slug>") overrides these code defaults.
  const exp = EXPERIENCES.find((e) => e.slug === slug);
  const image = exp?.image?.split("?")[0]; // strip dead resize params for OG

  return buildPageMetadata({
    pageKey: `experience:${slug}`,
    path: `/experiences/${slug}`,
    fallbackTitle: exp?.name || slug.split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" "),
    fallbackDescription: exp?.description || "Vrindavan experience guide from RK Residency.",
    fallbackImage: image,
  });
}

export default async function ExperienceDetailRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ExperienceDetailPage slug={slug} />;
}
