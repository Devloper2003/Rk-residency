import { PrivacyPolicyPage } from "@/components/rk/pages/PrivacyPolicyPage";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";


const pageTitle = "Privacy Policy — RK Residency Vrindavan";
const pageDescription = "How RK Residency collects, uses, stores and protects your personal information when you book a stay or visit our website.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "privacy-policy",
    path: "/privacy-policy",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/hero-vrindavan.webp",
  });
}

export default function PrivacyPolicyRoute() {
  return <PrivacyPolicyPage />;
}
