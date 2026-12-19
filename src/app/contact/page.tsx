import { ContactPage } from "@/components/rk/pages/ContactPage";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";


const pageTitle = "Contact RK Residency | Hotel in Kailash Nagar, Vrindavan";
const pageDescription = "RK Residency, Kailash Nagar, Vrindavan, Mathura, UP 281121. Concierge replies within 4 hours.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "contact",
    path: "/contact",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/hero-vrindavan.webp",
  });
}

export default function ContactRoute() {
  return <ContactPage />;
}
