import { DataDeletionPage } from "@/components/rk/pages/DataDeletionPage";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";

const pageTitle = "Data Deletion Instructions — RK Residency Vrindavan";
const pageDescription = "How to request deletion of your personal data collected by RK Residency Vrindavan — via email, phone or in person.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "data-deletion",
    path: "/data-deletion",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/hero-vrindavan.webp",
  });
}

export default function DataDeletionRoute() {
  return <DataDeletionPage />;
}
