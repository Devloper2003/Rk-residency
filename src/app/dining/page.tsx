import { DiningPage } from "@/components/rk/pages/DiningPage";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";


const pageTitle = "Satvik Dining — RK Residency Vrindavan";
const pageDescription = "Pure satvik dining — no onion, no garlic. Braj Thali, rabri-jalebi and tulsi tea at the rooftop Yamuna Pavilion, RK Residency Vrindavan.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "dining",
    path: "/dining",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/satvik-dining.webp",
  });
}

export default function DiningRoute() {
  return <DiningPage />;
}
