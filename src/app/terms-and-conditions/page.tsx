import { TermsPage } from "@/components/rk/pages/TermsPage";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";


const pageTitle = "Terms & Conditions — RK Residency Vrindavan";
const pageDescription = "Booking terms, check-in and check-out, payment terms, hotel rules, damage liability and force majeure for RK Residency, Vrindavan.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "terms-and-conditions",
    path: "/terms-and-conditions",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/hero-vrindavan.webp",
  });
}

export default function TermsRoute() {
  return <TermsPage />;
}
