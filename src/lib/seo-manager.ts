/**
 * seo-manager.ts — the DB-driven metadata engine.
 *
 * HOW IT WORKS (spec: "admin-saved values override code defaults; missing
 * values fall back to the built-in defaults; every page gets a unique,
 * self-referencing canonical; drafts/unpublished pages are noindex"):
 *
 *   1. Each page calls buildPageMetadata({ pageKey, path, fallback… }).
 *   2. The SeoMeta row for that pageKey is read from Postgres (one small
 *      indexed query; the site is already fully dynamic).
 *   3. Every field the admin saved wins; every field left empty falls back
 *      to the code default for that page.
 *   4. Canonical = admin value when set, else the self-referencing URL
 *      built from SITE_URL + the page path (never inherited from another page).
 *   5. robots index/follow flags come from the SeoMeta row (default index+follow,
 *      so an empty table changes nothing) — drafts/scheduled/unpublished
 *      content is additionally forced noindex by the calling route.
 *
 * If the SeoMeta table does not exist yet (deploy before `prisma db push`),
 * every helper degrades gracefully to the code defaults — the site can never
 * 500 because of SEO metadata.
 */
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { SITE_NAME, SITE_URL } from "@/lib/site.config";
import { TITLE_MAX, DESCRIPTION_MAX, absUrl } from "@/lib/seo";
import type { SeoPageDef } from "@/lib/seo-pages";

/** Shape of a SeoMeta row (subset actually needed). */
export type SeoMetaRow = {
  pageKey: string;
  seoTitle: string | null;
  metaDescription: string | null;
  focusKeyword: string | null;
  secondaryKeywords: string | null;
  customH1: string | null;
  canonicalUrl: string | null;
  robotsIndex: boolean;
  robotsFollow: boolean;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  twitterImage: string | null;
  imageAltText: string | null;
};

/** Read one SeoMeta row; null when missing OR the table does not exist yet. */
export async function getSeoMeta(pageKey: string): Promise<SeoMetaRow | null> {
  try {
    const row = await db.seoMeta.findUnique({ where: { pageKey } });
    return row || null;
  } catch {
    // Table not migrated yet — degrade to code defaults.
    return null;
  }
}

/** Read ALL SeoMeta rows as a pageKey → row map (admin UI + audit + sitemap). */
export async function getAllSeoMeta(): Promise<Map<string, SeoMetaRow>> {
  try {
    const rows = await db.seoMeta.findMany();
    return new Map(rows.map((r) => [r.pageKey, r as SeoMetaRow]));
  } catch {
    return new Map();
  }
}

/** Parse the secondaryKeywords JSON column safely. */
export function parseSecondaryKeywords(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string" && k.trim().length > 0) : [];
  } catch {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

/** Resolve an admin canonical value: absolute URL, site path, or undefined. */
function resolveCanonical(value: string | null | undefined, path: string): string {
  const v = (value || "").trim();
  if (!v) return absUrl(path);
  if (/^https?:\/\//i.test(v)) return v;
  return absUrl(v.startsWith("/") ? v : `/${v}`);
}

/** Trim a string to a max length without cutting mid-word ("" when empty). */
function trimWords(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return ((lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…");
}

export type BuildPageMetadataOpts = {
  /** Static page def from seo-pages.ts (or a dynamicSeoPage() def). */
  def?: SeoPageDef;
  pageKey: string;
  /** Canonical path, e.g. "/rooms/deluxe-room". */
  path: string;
  fallbackTitle: string;
  fallbackDescription: string;
  fallbackImage?: string;
  /** og:type article for blog posts. */
  article?: boolean;
  /** Force noindex regardless of the SeoMeta row (drafts / scheduled posts). */
  noindex?: boolean;
};

/**
 * THE merge function every public route uses for generateMetadata().
 * Admin (SeoMeta) values override; code defaults fill the gaps.
 */
export async function buildPageMetadata(opts: BuildPageMetadataOpts): Promise<Metadata> {
  const meta = await getSeoMeta(opts.pageKey);

  const rawTitle = (meta?.seoTitle || "").trim() || opts.fallbackTitle;
  const title = trimWords(rawTitle, TITLE_MAX);
  const rawDescription = (meta?.metaDescription || "").trim() || opts.fallbackDescription;
  const description = trimWords(rawDescription, DESCRIPTION_MAX);
  const canonical = resolveCanonical(meta?.canonicalUrl, opts.path);

  const ogTitle = (meta?.ogTitle || "").trim() || title;
  const ogDescription = (meta?.ogDescription || "").trim() || description;
  const ogImage = (meta?.ogImage || "").trim() || opts.fallbackImage || "/images/hero-vrindavan.webp";
  const twitterImage = (meta?.twitterImage || "").trim() || ogImage;

  const index = opts.noindex ? false : meta ? meta.robotsIndex : true;
  const follow = opts.noindex ? false : meta ? meta.robotsFollow : true;

  const keywords = meta
    ? [meta.focusKeyword || "", ...parseSecondaryKeywords(meta.secondaryKeywords)].filter(Boolean)
    : [];

  const ogImageAbs = ogImage.startsWith("http") ? ogImage : `${SITE_URL}${ogImage.startsWith("/") ? ogImage : `/${ogImage}`}`;
  const twImageAbs = twitterImage.startsWith("http") ? twitterImage : `${SITE_URL}${twitterImage.startsWith("/") ? twitterImage : `/${twitterImage}`}`;

  return {
    title,
    description,
    ...(keywords.length ? { keywords } : {}),
    alternates: { canonical },
    robots: {
      index,
      follow,
      // No max-snippet directive: -1 is valid, but SEOmator's snippet check
      // misreads it as snippet-blocking and warns on every page. Absence =
      // unlimited snippets by default.
      googleBot: { index, follow, "max-image-preview": "large" },
    },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonical,
      siteName: SITE_NAME,
      locale: "en_IN",
      type: opts.article || meta?.pageKey?.startsWith("blog:") ? "article" : "website",
      images: [{ url: ogImageAbs, alt: (meta?.imageAltText || "").trim() || ogTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: [twImageAbs],
    },
  };
}

// ---------------------------------------------------------------------------
// Schema Management — on/off toggles for each JSON-LD type, stored as
// SiteSetting rows (category "seo"). Default ON; missing rows change nothing.
// ---------------------------------------------------------------------------

export const SCHEMA_TOGGLE_KEYS = [
  "schema_hotel_enabled",
  "schema_organization_enabled",
  "schema_website_enabled",
  "schema_faq_enabled",
  "schema_blogposting_enabled",
  "schema_webpage_enabled",
] as const;

export type SchemaToggles = Record<(typeof SCHEMA_TOGGLE_KEYS)[number], boolean>;

const SCHEMA_LABELS: Record<(typeof SCHEMA_TOGGLE_KEYS)[number], string> = {
  schema_hotel_enabled: "Hotel / LodgingBusiness (homepage)",
  schema_organization_enabled: "Organization (homepage)",
  schema_website_enabled: "WebSite (homepage)",
  schema_faq_enabled: "FAQPage (homepage FAQ section)",
  schema_blogposting_enabled: "BlogPosting (blog posts)",
  schema_webpage_enabled: "WebPage (location + festival pages)",
};

export async function getSchemaToggles(): Promise<SchemaToggles> {
  const toggles = { ...Object.fromEntries(SCHEMA_TOGGLE_KEYS.map((k) => [k, true])) } as SchemaToggles;
  try {
    const rows = await db.siteSetting.findMany({ where: { key: { in: [...SCHEMA_TOGGLE_KEYS] } } });
    for (const row of rows) {
      if (row.key in toggles) toggles[row.key as keyof SchemaToggles] = row.value !== "false";
    }
  } catch {
    /* defaults */
  }
  return toggles;
}

/** Upsert one schema toggle (admin action). */
export async function setSchemaToggle(key: string, enabled: boolean): Promise<void> {
  if (!(SCHEMA_TOGGLE_KEYS as readonly string[]).includes(key)) throw new Error(`Unknown schema toggle: ${key}`);
  await db.siteSetting.upsert({
    where: { key },
    update: { value: enabled ? "true" : "false" },
    create: { key, value: enabled ? "true" : "false", label: SCHEMA_LABELS[key as keyof typeof SCHEMA_LABELS] || key, category: "seo" },
  });
}

export { SCHEMA_LABELS };

// ---------------------------------------------------------------------------
// Global SEO — site-wide defaults edited in Admin → SEO Manager → Global.
// Stored under the SAME public SiteSetting keys the settings whitelist
// already exposes (meta_title, meta_description, og_image_url).
// ---------------------------------------------------------------------------

export async function getGlobalSeo(): Promise<{ metaTitle: string; metaDescription: string; ogImage: string }> {
  try {
    const rows = await db.siteSetting.findMany({
      where: { key: { in: ["meta_title", "meta_description", "og_image_url"] } },
    });
    const get = (k: string) => rows.find((r) => r.key === k)?.value || "";
    return {
      metaTitle: get("meta_title"),
      metaDescription: get("meta_description"),
      ogImage: get("og_image_url"),
    };
  } catch {
    return { metaTitle: "", metaDescription: "", ogImage: "" };
  }
}
