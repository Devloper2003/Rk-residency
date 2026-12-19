import { EditorialPolicyPage } from "@/components/rk/pages/EditorialPolicyPage";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";

const pageTitle = "Editorial Policy — RK Residency Vrindavan";
const pageDescription = "How content on rkresidencyvrindavan.in is written, reviewed and kept accurate — real data only, owner-reviewed, with a public corrections policy.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "editorial-policy",
    path: "/editorial-policy",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/hero-vrindavan.webp",
  });
}

export default function EditorialPolicyRoute() {
  return <EditorialPolicyPage />;
}
