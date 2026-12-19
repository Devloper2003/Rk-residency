import { CancellationPage } from "@/components/rk/pages/CancellationPage";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";


const pageTitle = "Cancellation & Refund Policy — RK Residency Vrindavan";
const pageDescription = "Cancellation timelines, refund eligibility, no-show policy and date-change rules for reservations at RK Residency, Vrindavan.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "cancellation-policy",
    path: "/cancellation-policy",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/hero-vrindavan.webp",
  });
}

export default function CancellationRoute() {
  return <CancellationPage />;
}
