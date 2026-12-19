import { FestivalCalendar } from "@/components/rk/FestivalCalendar";
import type { Metadata } from "next";
import { buildPageMetadata, getSchemaToggles } from "@/lib/seo-manager";

import { breadcrumbJsonLd, webPageJsonLd } from "@/lib/schema-org";

const pageTitle = "Braj Festival Calendar 2026 — RK Residency Vrindavan";
const pageDescription = "Makar Sankranti, Holi, Radhashtami, Janmashtami and Sharad Purnima — plan your Vrindavan pilgrimage around the Braj festival calendar.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "festivals",
    path: "/festivals",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/marigold-garland.webp",
  });
}

export default async function FestivalsRoute() {
  // Schema Management toggles (SEO Manager) — WebPage JSON-LD on/off.
  const toggles = await getSchemaToggles();
  return (
    <>
      {/* BreadcrumbList — server-rendered (this page does not use PageShell) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Festival Calendar", path: "/festivals" },
            ])
          ),
        }}
      />
      {toggles.schema_webpage_enabled && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(webPageJsonLd({ path: "/festivals", name: pageTitle, description: pageDescription })),
          }}
        />
      )}
      <FestivalCalendar />
    </>
  );
}
