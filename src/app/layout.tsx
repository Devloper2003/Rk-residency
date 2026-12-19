import { NextRouterBridge } from "@/components/rk/NextRouterBridge";
import type { Metadata } from "next";
import Script from "next/script";
import { headers } from "next/headers";
import { Playfair_Display, Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { VisitorTracker } from "@/components/rk/VisitorTracker";
import { GoogleTagManager } from "@/components/rk/GoogleTagManager";
import { GoogleAnalytics } from "@/components/rk/GoogleAnalytics";
import { SITE_URL } from "@/lib/site.config";
import { OG_IMAGE_DEFAULT, OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT } from "@/lib/seo";
import { getGlobalSeo } from "@/lib/seo-manager";
import { GlobalBookingWidget } from "@/components/rk/GlobalBookingWidget";
import { GlobalChrome } from "@/components/rk/GlobalChrome";
import { IconSprite } from "@/components/rk/Motifs";
import { ThemeProvider } from "@/components/rk/ThemeProvider";
import { SiteContentProvider } from "@/lib/site-content";
import { db } from "@/lib/db";
import { getSeoKeywords } from "@/lib/seo-keywords.server";

/**
 * OWNER RULE (Nov 2026): every public page re-renders per request so
 * admin-managed content (SEO keywords, page texts, images) is always live
 * without a rebuild. Root-level force-dynamic covers the whole segment tree,
 * including pages that were previously statically prerendered.
 */
export const dynamic = "force-dynamic";

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

/**
 * Root metadata — resolved PER REQUEST (force-dynamic) from two admin systems:
 *  1. Global SEO (Admin → SEO Manager → Global): SiteSetting keys meta_title /
 *     meta_description / og_image_url override the code defaults when saved.
 *  2. Keywords (Admin → SEO Keywords): the middleware tags every request with
 *     x-rk-pathname, so the layout resolves the page-specific keyword set
 *     first, then the global admin list, then the code defaults.
 * Canonicals are deliberately NOT set here — each route sets its own
 * self-referencing canonical so no page inherits another page's canonical.
 */
export async function generateMetadata(): Promise<Metadata> {
  let pathname: string | undefined;
  try {
    pathname = (await headers()).get("x-rk-pathname") || undefined;
  } catch {
    pathname = undefined;
  }
  const [{ keywords }, g] = await Promise.all([
    getSeoKeywords(pathname),
    getGlobalSeo(),
  ]);

  // Real-claims canon (live-audited Dec 2026): title/description must stay
  // truthful; admin Global SEO values override these code defaults when set.
  // Description length 157 chars — SEOmator recommends 120-160.
  const title = g.metaTitle || "Hotel near Prem Mandir & ISKCON, Vrindavan | RK Residency";
  const description =
    g.metaDescription ||
    "Clean, family-friendly rooms near Prem Mandir & ISKCON Vrindavan. Satvik breakfast, serene AC rooms, honest direct-booking rates in Kailash Nagar, Vrindavan.";
  const image = g.ogImage || OG_IMAGE_DEFAULT;

  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    authors: [{ name: "RK Residency" }],
    keywords,
    openGraph: {
      title,
      description,
      url: "/",
      siteName: "RK Residency",
      locale: "en_IN",
      type: "website",
      images: [
        {
          // WhatsApp-safe JPEG cover — chat apps (WhatsApp/iMessage) do not
          // render WebP previews, so og:image must always be a 1200x630 JPEG.
          url: image,
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          alt: "RK Residency — golden-hour view of Vrindavan temple skyline",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
      },
    },
    icons: {
      icon: "/uploads/rk-residency-vrindavan-logo.webp",
      apple: "/uploads/rk-residency-vrindavan-logo.webp",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Server-side content hydration: read the live SiteContent map (every
  // admin-editable text + image on the site) once per request and provide
  // it to all client sections. First paint therefore shows the ADMIN-SET
  // values — hardcoded code fallbacks are no longer visible, ever. The
  // fetch is wrapped in try/catch: if the DB is unreachable the map is
  // simply empty and consumers use their code fallbacks (previous behaviour).
  let initialContent: Record<string, string> = {};
  try {
    const rows = await db.siteContent.findMany({ select: { key: true, value: true } });
    initialContent = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  } catch {
    // Fall back to empty map — sections use their code fallbacks.
  }
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Preconnect to the tag manager origin — SEO audit: render-blocking
            resources warn about a missing preconnect for googletagmanager. */}
        <link rel="preconnect" href="https://www.googletagmanager.com" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
      </head>
      <body
        suppressHydrationWarning
        className={`${playfair.variable} ${cormorant.variable} ${inter.variable} antialiased bg-ivory text-charcoal font-sans`}
             >
        {/* Shared SVG sprite defs — every Lotus/Star/Quote/BadgeCheck on the
            site references these via <use>, saving ~120KB of duplicated
            inline SVG markup on the homepage (SEO audit Dec 2026). */}
        <IconSprite />
        {/* Accessibility: skip-to-content as the FIRST focusable element.
            #main-content is set on each route's <main> landmark. */}
        <a
          href="#main-content"
          className="sr-only z-[200] rounded-lg bg-teal px-4 py-2 font-display text-sm font-semibold text-ivory focus:not-sr-only focus:absolute focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        {/* Google Tag Manager (noscript) — per GTM spec this must be the FIRST
            element inside <body>, right after the opening tag. */}
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-KSSWNL9K"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
            title="Google Tag Manager"
          />
        </noscript>
        {/* Google Tag Manager — loaded with beforeInteractive so Next.js injects
            it as high in the <head> as possible, exactly as GTM requires. */}
        <Script id="google-tag-manager" strategy="beforeInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
          new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
          j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
          'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
          })(window,document,'script','dataLayer','GTM-KSSWNL9K');`}
        </Script>
        <ThemeProvider>
         <SiteContentProvider initial={initialContent}>
          <NextRouterBridge />
        {children}
        
        <GlobalBookingWidget />
        <VisitorTracker />
        <GoogleAnalytics />
        <SonnerToaster position="bottom-right" richColors closeButton />
        {/* Site-wide footer (NAP + Google profile link) + sticky WhatsApp CTA —
            one single source for every page; hidden on /admin & /booking-doc. */}
        <GlobalChrome />
          </SiteContentProvider>
          </ThemeProvider>
        {/* Razorpay Checkout.js — loaded lazily, only used when user pays */}
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          strategy="lazyOnload"
        />
      </body>
    </html>
  );
}

