/**
 * redirect-sources.ts — the STATIC (code-level) redirect table.
 *
 * Single source of truth, imported by BOTH:
 *   • next.config.ts  → async redirects()  (Next applies these 308s at the
 *     edge, BEFORE any route or DB logic, so these paths never serve HTML)
 *   • src/app/sitemap.ts → so the sitemap can exclude every source path —
 *     a sitemap entry that redirects is flagged by Google Search Console
 *     ("Submitted URL redirected") and wastes crawl budget. (DB-driven
 *     RedirectRule sources are excluded separately in sitemap.ts.)
 *
 * WHY THIS LIST EXISTS (Audit H4): duplicate blog posts — the thin duplicate
 * is 308'd to the rich canonical post. The duplicate row should ideally also
 * be unpublished in Admin → Blog; until then the sitemap exclusion here keeps
 * the redirected URL out of the sitemap.
 *
 * Keep additions here — never re-introduce inline literals in next.config.ts,
 * or the sitemap and the edge redirects will drift apart again.
 */
export type StaticRedirect = {
  source: string;
  destination: string;
  permanent: boolean;
};

export const STATIC_REDIRECTS: StaticRedirect[] = [
  // Audit H4: duplicate blog posts — 301 the thin duplicate to the rich
  // canonical post. Owner unpublishes the duplicate row in Admin → Blog.
  {
    source: "/blog/janmashtami-2026-vrindavan-calendar",
    destination: "/blog/janmashtami-in-vrindavan-2026",
    permanent: true,
  },
  {
    source: "/blog/banke-bihari-mandir-darshan-guide",
    destination: "/blog/banke-bihari-darshan-guide",
    permanent: true,
  },
];

/** Normalized source paths for sitemap filtering (trailing slashes stripped). */
export const STATIC_REDIRECT_SOURCE_PATHS: Set<string> = new Set(
  STATIC_REDIRECTS.map((r) => r.source.replace(/\/+$/, "") || "/"),
);
