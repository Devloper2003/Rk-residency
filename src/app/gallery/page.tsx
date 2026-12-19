import { GalleryPage } from "@/components/rk/pages/GalleryPage";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";


const pageTitle = "Gallery — RK Residency Vrindavan";
const pageDescription = "Step inside RK Residency — calm family spaces, temple streets, festival colour and the changing moods of Vrindavan through the year.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "gallery",
    path: "/gallery",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/marigold-garland.webp",
  });
}

export default function GalleryRoute() {
  return <GalleryPage />;
}
