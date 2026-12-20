/**
 * /api/admin/seo/audit — SEO Audit Dashboard engine.
 *
 * Scans EVERY manageable page (static registry + live rooms/blog/offers/
 * experiences/locations) plus media, schema and redirects, and reports:
 *   - missing / too-long / duplicate <title> and meta descriptions
 *   - missing H1 (no custom H1 and no default H1)
 *   - missing image alt text (media library + blog covers + SeoMeta alts)
 *   - missing / invalid canonicals (cross-host canonicals are flagged)
 *   - schema issues (all toggles off, missing verified rating, broken JSON-LD)
 *   - broken internal links (hrefs in SiteContent + blog bodies that do not
 *     resolve to a known route / upload / redirect source)
 *   - noindex pages that would still appear in the sitemap
 *   - redirect chains / loops in RedirectRule
 *
 * GET → { generatedAt, summary, issues[] } (severity: error | warning | info)
 *
 * DEGRADE-INDEPENDENTLY (same philosophy as /api/admin/seo, commit 7c1cb93):
 * the audit runs ~16 DB queries — the most of any admin endpoint — so a single
 * transient Neon/transport failure (or a missing table on an unmigrated DB)
 * used to 500 the WHOLE audit and the owner just saw a bare "Audit failed"
 * toast. Now every DB-reading step is wrapped separately: a failed step is
 * reported as a warning issue naming the step and the real error, and the
 * rest of the audit still completes.
 */
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAdmin } from "@/lib/admin-auth";
import { SEO_PAGES, dynamicSeoPage, EXPERIENCE_SLUGS, type SeoPageDef } from "@/lib/seo-pages";
import { getAllSeoMeta, getSchemaToggles, parseSecondaryKeywords } from "@/lib/seo-manager";
import { hotelJsonLd, faqJsonLd, organizationJsonLd, webSiteJsonLd, blogPostingJsonLd } from "@/lib/schema-org";
import { FAQS } from "@/lib/faq-data";
import { BUSINESS } from "@/lib/site.config";
import { TITLE_MAX, DESCRIPTION_MAX } from "@/lib/seo";
import { publicPostWhere } from "@/lib/blog-utils";

export const dynamic = "force-dynamic";

type Issue = {
  severity: "error" | "warning" | "info";
  category: string;
  pageKey?: string;
  path?: string;
  message: string;
};

const shortReason = (e: unknown): string => {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.replace(/\s+/g, " ").trim().slice(0, 140) || "unknown error";
};

/** Run one DB-reading audit step; on failure record a degraded-issue, don't 500. */
async function safeStep(label: string, run: () => Promise<void>, issues: Issue[]): Promise<void> {
  try {
    await run();
  } catch (e) {
    console.error(`[/api/admin/seo/audit] ${label} check failed (degraded):`, e);
    issues.push({
      severity: "warning",
      category: "Audit",
      message: `"${label}" check could not run this time — the rest of the audit is still valid. Reason: ${shortReason(e)}`,
    });
  }
}

/** Collect every manageable page def (same as /api/admin/seo GET).
 *  Each live group degrades independently — a rooms blip must not hide
 *  the blog/offer/location pages from the audit. */
async function collectPages(issues: Issue[]): Promise<SeoPageDef[]> {
  const [rooms, posts, offers, locationRows] = await Promise.all([
    db.room.findMany({ select: { slug: true, name: true, description: true, imageUrls: true } }).catch((e) => { issues.push({ severity: "warning", category: "Audit", message: `Rooms could not be audited this time. Reason: ${shortReason(e)}` }); return []; }),
    db.blogPost.findMany({ where: publicPostWhere(), select: { slug: true, title: true, excerpt: true, imageUrl: true } }).catch((e) => { issues.push({ severity: "warning", category: "Audit", message: `Blog posts could not be audited this time. Reason: ${shortReason(e)}` }); return []; }),
    db.offer.findMany({ where: { validUntil: { gte: new Date() } }, select: { slug: true, title: true, tagline: true, description: true, imageUrl: true } }).catch((e) => { issues.push({ severity: "warning", category: "Audit", message: `Offers could not be audited this time. Reason: ${shortReason(e)}` }); return []; }),
    db.seoMeta.findMany({ where: { pageKey: { startsWith: "location:" } }, select: { pageKey: true } }).catch((e) => { issues.push({ severity: "warning", category: "Audit", message: `Location pages could not be audited this time. Reason: ${shortReason(e)}` }); return []; }),
  ]);
  return [
    ...SEO_PAGES,
    ...rooms.map((r) => dynamicSeoPage({ kind: "room", slug: r.slug, label: r.name, path: `/rooms/${r.slug}`, defaultTitle: r.name, defaultDescription: r.description, defaultH1: r.name })),
    ...posts.map((p) => dynamicSeoPage({ kind: "blog", slug: p.slug, label: p.title, path: `/blog/${p.slug}`, defaultTitle: p.title, defaultDescription: p.excerpt, defaultH1: p.title, article: true })),
    ...offers.map((o) => dynamicSeoPage({ kind: "offer", slug: o.slug, label: o.title, path: `/offers/${o.slug}`, defaultTitle: o.title, defaultDescription: o.tagline || o.description, defaultH1: o.title })),
    ...EXPERIENCE_SLUGS.map((slug) => {
      const label = slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      return dynamicSeoPage({ kind: "experience", slug, label, path: `/experiences/${slug}`, defaultTitle: `${label} — Darshan Guide | RK Residency`, defaultDescription: `Timings, history and darshan tips for ${label}, Vrindavan — from RK Residency, Kailash Nagar.`, defaultH1: label });
    }),
    ...locationRows.map((row) => {
      const slug = row.pageKey.slice("location:".length);
      const label = slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      return dynamicSeoPage({ kind: "location", slug, label, path: `/location/${slug}`, defaultTitle: `${label} — Stays near ${label} | RK Residency`, defaultDescription: `RK Residency near ${label}, Vrindavan.`, defaultH1: label });
    }),
  ];
}

/** All internal paths that are allowed to appear in href="/…" content links. */
async function knownInternalPaths(): Promise<Set<string>> {
  const [rooms, posts, offers, uploads, redirects] = await Promise.all([
    db.room.findMany({ select: { slug: true } }),
    db.blogPost.findMany({ where: publicPostWhere(), select: { slug: true } }),
    db.offer.findMany({ select: { slug: true } }),
    db.mediaAsset.findMany({ select: { filename: true } }),
    db.redirectRule.findMany({ where: { isActive: true }, select: { sourcePath: true } }),
  ]);
  const set = new Set<string>([
    ...SEO_PAGES.map((p) => p.path),
    ...rooms.map((r) => `/rooms/${r.slug}`),
    ...posts.map((p) => `/blog/${p.slug}`),
    ...offers.map((o) => `/offers/${o.slug}`),
    ...EXPERIENCE_SLUGS.map((s) => `/experiences/${s}`),
    ...uploads.map((u) => `/uploads/${u.filename}`),
    ...redirects.map((r) => r.sourcePath),
    "/booking-doc", // token-gated pages (never crawled)
  ]);
  return set;
}

function validateJsonLd(label: string, obj: unknown, issues: Issue[]) {
  try {
    const json = JSON.parse(JSON.stringify(obj));
    if (!json || typeof json !== "object" || !json["@context"] || !json["@type"]) {
      issues.push({ severity: "error", category: "Schema", message: `${label}: JSON-LD missing @context/@type` });
    }
  } catch {
    issues.push({ severity: "error", category: "Schema", message: `${label}: JSON-LD does not round-trip (invalid structure)` });
  }
}

export async function GET(req: Request) {
  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const issues: Issue[] = [];
    const [pages, seoRows, toggles] = await Promise.all([
      collectPages(issues),
      getAllSeoMeta(),
      getSchemaToggles(),
    ]);

    // ---------- 1. Titles & descriptions ----------
    const titleCount = new Map<string, string[]>();
    const descCount = new Map<string, string[]>();
    for (const def of pages) {
      const meta = seoRows.get(def.pageKey);
      const title = (meta?.seoTitle || "").trim() || def.defaultTitle;
      const desc = (meta?.metaDescription || "").trim() || def.defaultDescription;
      if (!title) issues.push({ severity: "error", category: "Title", pageKey: def.pageKey, path: def.path, message: `Missing SEO title` });
      else if (title.length > TITLE_MAX) issues.push({ severity: "warning", category: "Title", pageKey: def.pageKey, path: def.path, message: `Title is ${title.length} chars (limit ${TITLE_MAX}): "${title}"` });
      if (!desc) issues.push({ severity: "error", category: "Description", pageKey: def.pageKey, path: def.path, message: `Missing meta description` });
      else if (desc.length > DESCRIPTION_MAX) issues.push({ severity: "warning", category: "Description", pageKey: def.pageKey, path: def.path, message: `Description is ${desc.length} chars (limit ${DESCRIPTION_MAX})` });

      const tKey = title.toLowerCase().replace(/\s+/g, " ").trim();
      const dKey = desc.toLowerCase().replace(/\s+/g, " ").trim();
      if (tKey) titleCount.set(tKey, [...(titleCount.get(tKey) || []), def.pageKey]);
      if (dKey) descCount.set(dKey, [...(descCount.get(dKey) || []), def.pageKey]);
    }
    for (const [, keys] of titleCount) {
      if (keys.length > 1) issues.push({ severity: "error", category: "Title", message: `DUPLICATE title on ${keys.length} pages: ${keys.join(", ")}` });
    }
    for (const [, keys] of descCount) {
      if (keys.length > 1) issues.push({ severity: "error", category: "Description", message: `DUPLICATE meta description on ${keys.length} pages: ${keys.join(", ")}` });
    }

    // ---------- 2. H1s ----------
    for (const def of pages) {
      const meta = seoRows.get(def.pageKey);
      const h1 = (meta?.customH1 || "").trim() || (def.defaultH1 || "").trim();
      if (!h1) issues.push({ severity: "warning", category: "H1", pageKey: def.pageKey, path: def.path, message: `No H1 defined (add a Custom H1 in SEO Manager)` });
    }
    const h1Count = new Map<string, string[]>();
    for (const def of pages) {
      const meta = seoRows.get(def.pageKey);
      const h1 = (meta?.customH1 || "").trim();
      if (h1) h1Count.set(h1.toLowerCase(), [...(h1Count.get(h1.toLowerCase()) || []), def.pageKey]);
    }
    for (const [h1, keys] of h1Count) {
      if (keys.length > 1) issues.push({ severity: "warning", category: "H1", message: `Duplicate custom H1 "${h1}" on: ${keys.join(", ")}` });
    }

    // ---------- 3. Image alt text ----------
    await safeStep("Image alt", async () => {
      const [missingAltAssets, postsMissingCoverAlt] = await Promise.all([
        db.mediaAsset.count({ where: { OR: [{ alt: null }, { alt: "" }] } }),
        db.blogPost.count({ where: { OR: [{ coverAlt: null }, { coverAlt: "" }] } }),
      ]);
      if (missingAltAssets > 0) {
        issues.push({ severity: "warning", category: "Image Alt", message: `${missingAltAssets} media-library file(s) have no alt text — fix in Admin → Media Library` });
      }
      if (postsMissingCoverAlt > 0) {
        issues.push({ severity: "warning", category: "Image Alt", message: `${postsMissingCoverAlt} blog post(s) missing cover image alt text (coverAlt)` });
      }
      for (const def of pages) {
        const meta = seoRows.get(def.pageKey);
        const alt = (meta?.imageAltText || "").trim();
        const ogImage = (meta?.ogImage || "").trim() || def.defaultImage;
        if (ogImage && !alt) {
          issues.push({ severity: "info", category: "Image Alt", pageKey: def.pageKey, path: def.path, message: `OG image set but no image alt text — add one for accessibility + image SEO` });
        }
      }
    }, issues);

    // ---------- 4. Canonicals ----------
    for (const def of pages) {
      const meta = seoRows.get(def.pageKey);
      const canonical = (meta?.canonicalUrl || "").trim();
      if (!canonical) continue; // self-referencing default — fine
      try {
        const url = new URL(canonical, "https://example.com");
        if (/^https?:/i.test(canonical) && url.host !== new URL(process.env.SITE_URL || "https://www.rkresidencyvrindavan.in").host) {
          issues.push({ severity: "warning", category: "Canonical", pageKey: def.pageKey, path: def.path, message: `Canonical points at another domain (${url.host}) — deliberate cross-post canonical?` });
        }
      } catch {
        issues.push({ severity: "error", category: "Canonical", pageKey: def.pageKey, path: def.path, message: `Invalid canonical URL: "${canonical}"` });
      }
    }

    // ---------- 5. Schema validity & completeness ----------
    validateJsonLd("Hotel", hotelJsonLd({ rooms: [{ basePrice: 1500 }], rating: BUSINESS.rating.value && BUSINESS.rating.count ? { value: BUSINESS.rating.value, count: BUSINESS.rating.count } : undefined }), issues);
    validateJsonLd("Organization", organizationJsonLd(), issues);
    validateJsonLd("WebSite", webSiteJsonLd(), issues);
    validateJsonLd("FAQPage", faqJsonLd(FAQS), issues);
    validateJsonLd("BlogPosting (sample)", blogPostingJsonLd({ title: "x", excerpt: "", imageUrl: null, publishedAt: null, updatedAt: new Date(), slug: "x" }), issues);
    if (!BUSINESS.rating.value || !BUSINESS.rating.count) {
      issues.push({ severity: "warning", category: "Schema", message: `AggregateRating not configured (site.config BUSINESS.rating) — Hotel JSON-LD will omit the star rating` });
    }
    const offToggles = Object.entries(toggles).filter(([, on]) => !on).map(([k]) => k);
    if (offToggles.length) {
      issues.push({ severity: "info", category: "Schema", message: `Schema blocks switched OFF: ${offToggles.join(", ")} (deliberate? re-enable in Schema Management)` });
    }

    // ---------- 6. noindex pages vs sitemap ----------
    const noindexPages = pages.filter((def) => {
      const meta = seoRows.get(def.pageKey);
      return meta && !meta.robotsIndex;
    });
    // The sitemap (src/app/sitemap.ts) mirrors THIS list — if these pages
    // ever reappear there, crawlers get a noindex+sitemap contradiction.
    const sitemapPaths = new Set(pages.filter((def) => !(seoRows.get(def.pageKey)?.robotsIndex === false)).map((def) => def.path));
    for (const def of noindexPages) {
      if (sitemapPaths.has(def.path)) {
        issues.push({ severity: "error", category: "Sitemap", pageKey: def.pageKey, path: def.path, message: `Page is noindex but still listed in sitemap.xml — remove it from the sitemap` });
      }
    }
    if (noindexPages.length) {
      issues.push({ severity: "info", category: "Sitemap", message: `${noindexPages.length} page(s) are set to noindex and are excluded from sitemap.xml: ${noindexPages.map((p) => p.path).join(", ")}` });
    }

    // ---------- 7. Broken internal links ----------
    await safeStep("Broken internal links", async () => {
      const known = await knownInternalPaths();
      const [contentRows, blogRows] = await Promise.all([
        db.siteContent.findMany({ select: { key: true, value: true } }),
        db.blogPost.findMany({ where: publicPostWhere(), select: { slug: true, body: true } }),
      ]);
      const hrefRe = /(?:href|to)=["'](\/[^"'#\s]*)["']/g;
      const checked = new Set<string>();
      for (const row of [...contentRows.map((r) => r.value), ...blogRows.map((r) => r.body)]) {
        let m: RegExpExecArray | null;
        hrefRe.lastIndex = 0;
        while ((m = hrefRe.exec(row || ""))) {
          const link = m[1];
          if (checked.has(link)) continue;
          checked.add(link);
          if (link.startsWith("/api/") || link.startsWith("/admin")) continue;
          const clean = link.replace(/\/+$/, "") || "/";
          if (!known.has(clean) && !known.has(link)) {
            issues.push({ severity: "warning", category: "Broken Link", path: link, message: `Internal link "${link}" does not resolve to a known page/upload/redirect — 404 risk` });
          }
        }
      }
    }, issues);

    // ---------- 8. Redirect health ----------
    await safeStep("Redirect health", async () => {
      const rules = await db.redirectRule.findMany({ where: { isActive: true } });
      const sources = new Set(rules.map((r) => r.sourcePath));
      for (const rule of rules) {
        const target = rule.targetPath.startsWith("http") ? (() => { try { return new URL(rule.targetPath).pathname; } catch { return rule.targetPath; } })() : rule.targetPath;
        const cleanTarget = target.replace(/\/+$/, "") || "/";
        if (cleanTarget === rule.sourcePath) {
          issues.push({ severity: "error", category: "Redirects", path: rule.sourcePath, message: `Redirect loop: ${rule.sourcePath} → itself` });
        } else if (sources.has(cleanTarget)) {
          issues.push({ severity: "warning", category: "Redirects", path: rule.sourcePath, message: `Redirect chain: ${rule.sourcePath} → ${cleanTarget} is itself a redirect source (fix the chain)` });
        }
      }
    }, issues);

    // ---------- 9. Editorial: focus keywords ----------
    let noFocusKeyword = 0;
    for (const def of pages) {
      const meta = seoRows.get(def.pageKey);
      if (!meta?.focusKeyword && !parseSecondaryKeywords(meta?.secondaryKeywords).length) noFocusKeyword++;
    }
    if (noFocusKeyword > 0) {
      issues.push({ severity: "info", category: "Keywords", message: `${noFocusKeyword}/${pages.length} page(s) have no focus/secondary keywords set (editorial field — optional, not a ranking factor)` });
    }

    const summary = {
      checkedPages: pages.length,
      errors: issues.filter((i) => i.severity === "error").length,
      warnings: issues.filter((i) => i.severity === "warning").length,
      info: issues.filter((i) => i.severity === "info").length,
    };

    return NextResponse.json({ generatedAt: new Date().toISOString(), summary, issues });
  } catch (e) {
    console.error("[/api/admin/seo/audit GET]", e);
    // Surface the REAL reason to the admin UI (the toast shows data.error)
    // instead of a bare "Audit failed" that gives the owner nothing to act on.
    return NextResponse.json({ error: `Audit failed: ${shortReason(e)}` }, { status: 500 });
  }
}
