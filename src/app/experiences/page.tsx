import { ExperiencesListPage } from "@/components/rk/pages/ExperiencesPages";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";

const pageTitle = "Vrindavan Experiences — RK Residency";
const pageDescription = "Banke Bihari, ISKCON, Prem Mandir, Nidhivan and Yamuna Aarti — timings, history and pilgrim tips for five sacred sites near RK Residency.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "experiences",
    path: "/experiences",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/yamuna-aarti.webp",
  });
}

export default function ExperiencesRoute() {
  return <ExperiencesListPage />;
}
