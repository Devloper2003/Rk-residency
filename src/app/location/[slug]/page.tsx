import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getSeoMeta, getGlobalSeo, getSchemaToggles } from "@/lib/seo-manager";
import { BUSINESS } from "@/lib/site.config";
import { breadcrumbJsonLd, webPageJsonLd } from "@/lib/schema-org";
import { MapPin, Footprints, Car, ArrowRight, BedDouble } from "lucide-react";

export const dynamic = "force-dynamic";

/**
 * /location/[slug] — Location Landing Pages (SEO Manager module).
 *
 * A page exists as soon as its SeoMeta row (pageKey "location:<slug>") is
 * created from Admin → SEO Manager → Locations. Content comes from the admin
 * fields (customH1 = heading, metaDescription = intro fallback) plus the
 * editable SiteContent key "location.<slug>.intro", and the VERIFIED distance
 * table from site.config — nothing is invented. Unknown slugs → 404.
 */

function prettify(slug: string): string {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = await getSeoMeta(`location:${slug}`);
  if (!meta) return { robots: { index: false, follow: false } }; // unknown page — nothing to index

  const global = await getGlobalSeo();
  const title = meta.seoTitle || `${prettify(slug)} — Stays near ${prettify(slug)} | RK Residency`;
  const description =
    meta.metaDescription ||
    global.metaDescription ||
    `RK Residency near ${prettify(slug)}, Vrindavan — a peaceful, family-friendly stay with satvik dining and darshan assistance.`;
  const image = meta.ogImage || global.ogImage || "/images/hero-vrindavan.webp";
  const canonical = meta.canonicalUrl || `/location/${slug}`;
  const isAbsolute = /^https?:\/\//i.test(canonical);

  return {
    title,
    description,
    alternates: { canonical: isAbsolute ? canonical : `https://www.rkresidencyvrindavan.in${canonical}` },
    robots: { index: meta.robotsIndex, follow: meta.robotsFollow },
    openGraph: {
      title: meta.ogTitle || title,
      description: meta.ogDescription || description,
      url: isAbsolute ? canonical : `https://www.rkresidencyvrindavan.in${canonical}`,
      siteName: "RK Residency",
      locale: "en_IN",
      type: "website",
      images: [{ url: image }],
    },
    twitter: {
      card: "summary_large_image",
      title: meta.ogTitle || title,
      description: meta.ogDescription || description,
      images: [image],
    },
  };
}

export default async function LocationLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const meta = await getSeoMeta(`location:${slug}`);
  if (!meta) notFound();
  const toggles = await getSchemaToggles();

  // Intro copy — editable from Admin → Content (key location.<slug>.intro),
  // falling back to the SEO description so the page is never empty.
  let intro = "";
  try {
    const row = await db.siteContent.findUnique({ where: { key: `location.${slug}.intro` } });
    intro = row?.value || "";
  } catch {
    /* content table unavailable — keep empty */
  }
  const heading = meta.customH1 || prettify(slug);
  const fallbackIntro = meta.metaDescription || `RK Residency is a peaceful, family-friendly stay near ${prettify(slug)}, Vrindavan — with satvik dining, serene rooms and concierge darshan assistance.`;

  // Verified distances (site.config) — the same single source of truth as the
  // homepage DistancesSection and the contact page.
  const distances = Object.values(BUSINESS.distances).filter((d) => d.km && d.time);

  return (
    <main id="main-content" className="min-h-screen bg-ivory text-charcoal">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: prettify(slug), path: `/location/${slug}` },
            ])
          ),
        }}
      />
      {toggles.schema_webpage_enabled && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(webPageJsonLd({ path: `/location/${slug}`, name: heading, description: meta.metaDescription || fallbackIntro })),
          }}
        />
      )}

      {/* Header band */}
      <section className="relative overflow-hidden bg-teal py-16 text-ivory lg:py-24">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <div className="mb-3 flex items-center justify-center gap-2 text-gold-soft">
            <MapPin size={16} />
            <span className="font-display text-xs uppercase tracking-[0.32em]">Vrindavan · Location Guide</span>
          </div>
          <h1 className="font-serif text-4xl font-semibold leading-tight sm:text-5xl">{heading}</h1>
          <p className="mx-auto mt-5 max-w-2xl font-display text-base leading-relaxed text-ivory/85 sm:text-lg">
            {intro || fallbackIntro}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href="/rooms"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-gold via-gold-soft to-gold px-6 py-3 text-sm font-semibold text-charcoal hover:from-gold-deep hover:to-gold"
            >
              <BedDouble className="h-4 w-4" /> View Rooms &amp; Rates
            </a>
            <a
              href="/contact"
              className="inline-flex items-center gap-2 rounded-full border border-ivory/40 bg-white/5 px-6 py-3 text-sm font-semibold text-ivory hover:border-gold"
            >
              Contact &amp; Directions <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Verified distances */}
      <section className="py-16 lg:py-20">
        <div className="mx-auto max-w-5xl px-6">
          <h2 className="text-center font-serif text-2xl font-semibold text-charcoal sm:text-3xl">
            Distances from RK Residency
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center font-display text-sm text-charcoal-soft">
            Exact, verified figures — plan each darshan around real distances.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {distances.map((d) => (
              <div key={d.label} className="rounded-2xl border border-charcoal/10 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="font-serif text-base font-semibold leading-snug text-charcoal">{d.label}</span>
                  {/walk/i.test(d.time) ? <Footprints className="h-4 w-4 shrink-0 text-teal" /> : <Car className="h-4 w-4 shrink-0 text-marsala" />}
                </div>
                <div className="mt-3 font-serif text-2xl font-bold text-teal">{d.km} km</div>
                <div className="mt-1 font-display text-xs uppercase tracking-wider text-charcoal-soft">{d.time}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
