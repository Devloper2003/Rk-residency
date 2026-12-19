import { NextRequest, NextResponse } from "next/server";

/**
 * SEO redirect middleware (Fix 3 + SEO Manager Redirects).
 *
 * All redirects are PERMANENT (301) and built from ONE source of truth:
 * the SITE_URL environment variable (see src/lib/site.config.ts).
 *
 *  1. Legacy domain (rkresidency.in / www.rkresidency.in) → SITE_URL
 *     (so the old domain never serves a duplicate copy of this site).
 *  2. Non-canonical variant of the final domain → canonical host
 *     (e.g. rkresidencyvrindavan.in → www.rkresidencyvrindavan.in when
 *     SITE_URL uses www; the reverse when it does not).
 *  3. http → https on the canonical host.
 *  4. Admin-managed redirects (SEO Manager → Redirects, RedirectRule table):
 *     the middleware fetches /api/redirects (public JSON of active rules)
 *     and caches it in-memory for 5 MINUTES per isolate — the edge runtime
 *     has no direct Postgres access, so this tiny lookup keeps redirects
 *     DB-managed without adding latency to ordinary requests. Chains are
 *     followed at most twice; loops resolve to no redirect.
 *
 * Notes:
 *  - Skipped in development unless FORCE_SEO_REDIRECTS=1, so localhost,
 *    preview deployments and tests are never redirected.
 *  - /api/webhooks/* is excluded — webhook receivers must never be 301'd.
 *  - Every pass-through response also carries the x-rk-pathname request
 *    header so the root layout's generateMetadata can resolve the
 *    PER-PAGE admin-managed SEO keywords (Admin → SEO Keywords) without
 *    each route needing its own metadata plumbing.
 *  - /api/* and /_next/* are excluded from admin-redirect matching (the
 *    matcher already skips _next and webhooks).
 *  - Vercel deployment step: attach ALL of these domains to the project so
 *    their DNS reaches this middleware: rkresidency.in, www.rkresidency.in,
 *    rkresidencyvrindavan.in, www.rkresidencyvrindavan.in (primary).
 */

const SITE_URL = (process.env.SITE_URL || "https://www.rkresidencyvrindavan.in").replace(/\/+$/, "");
const CANONICAL_HOST = new URL(SITE_URL).host; // e.g. www.rkresidencyvrindavan.in
const BARE_HOST = CANONICAL_HOST.replace(/^www\./, ""); // e.g. rkresidencyvrindavan.in

/** Legacy domains that must 301 to SITE_URL and never serve content. */
const LEGACY_HOSTS = new Set(["rkresidency.in", "www.rkresidency.in"]);

// ---------------------------------------------------------------------------
// Admin-managed redirects — in-memory cache (per middleware isolate)
// ---------------------------------------------------------------------------
type RedirectMap = Map<string, { target: string; code: number }>;
let redirectCache: { map: RedirectMap; fetchedAt: number } = { map: new Map(), fetchedAt: 0 };
const REDIRECT_TTL_MS = 5 * 60 * 1000; // 5 minutes

async function getRedirectMap(origin: string): Promise<RedirectMap> {
  const now = Date.now();
  if (now - redirectCache.fetchedAt < REDIRECT_TTL_MS) return redirectCache.map;
  // Edge-runtime-safe abort (AbortSignal.timeout is not polyfilled everywhere).
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${origin}/api/redirects`, {
      signal: controller.signal,
      headers: { "x-middleware-lookup": "1" },
    });
    if (res.ok) {
      const data = (await res.json()) as { rules: { sourcePath: string; targetPath: string; statusCode: number }[] };
      const map: RedirectMap = new Map();
      for (const r of data.rules || []) {
        map.set(normalizePath(r.sourcePath), { target: r.targetPath, code: r.statusCode === 302 ? 302 : 301 });
      }
      redirectCache = { map, fetchedAt: now };
    }
  } catch {
    // Lookup failure must never break traffic — serve stale or nothing.
    redirectCache = { map: redirectCache.map, fetchedAt: now };
  } finally {
    clearTimeout(timeoutId);
  }
  return redirectCache.map;
}

function normalizePath(p: string): string {
  if (/^https?:\/\//i.test(p)) return p;
  const withSlash = p.startsWith("/") ? p : `/${p}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, "") || "/" : "/";
}

/** Resolve up to 3 hops; returns the final target + status, or null. */
function resolveRedirect(map: RedirectMap, path: string): { target: string; code: number } | null {
  let current = path;
  for (let hops = 0; hops < 3; hops++) {
    const hit = map.get(current);
    if (!hit) return hops === 0 ? null : { target: current, code: 301 };
    if (/^https?:\/\//i.test(hit.target)) return hit; // absolute target — stop
    current = normalizePath(hit.target);
  }
  return null; // chain too deep — treat as loop, no redirect
}

function normalizeHost(raw: string): string {
  return raw.toLowerCase().replace(/\.$/, "");
}

export async function middleware(req: NextRequest) {
  if (process.env.NODE_ENV !== "production" && process.env.FORCE_SEO_REDIRECTS !== "1") {
    return withPathname(req, NextResponse.next());
  }

  const host = normalizeHost(req.headers.get("host") || "");
  if (!host) return NextResponse.next();

  const isLegacy = LEGACY_HOSTS.has(host);
  const isBareVariant = host === BARE_HOST && CANONICAL_HOST !== BARE_HOST;
  const isCanonical = host === CANONICAL_HOST;

  // Only known hosts are redirected — preview/staging hosts pass through.
  const needsHostRedirect = (isLegacy || isBareVariant) && !isCanonical;

  const proto = (
    req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "")
  ).toLowerCase();
  // http→https only matters on the canonical host; unknown/legacy hosts are
  // redirected to the https SITE_URL directly by the host rule above.
  const needsHttpsRedirect = isCanonical && proto !== "https";

  if (needsHostRedirect || needsHttpsRedirect) {
    const target = new URL(SITE_URL + req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(target, 301);
  }

  // --- SEO Manager redirects (admin-managed, DB rules via cached lookup) ---
  if (req.method === "GET" || req.method === "HEAD") {
    const incoming = req.nextUrl.pathname;
    if (!incoming.startsWith("/api/") && !incoming.startsWith("/_next")) {
      const map = await getRedirectMap(req.nextUrl.origin);
      const hit = resolveRedirect(map, normalizePath(incoming));
      if (hit) {
        const target = /^https?:\/\//i.test(hit.target)
          ? new URL(hit.target)
          : new URL(hit.target + req.nextUrl.search, req.nextUrl.origin);
        return NextResponse.redirect(target, hit.code);
      }
    }
  }

  return withPathname(req, NextResponse.next());
}

/**
 * Tag the pass-through request so server components (root layout
 * generateMetadata) can read the original pathname via headers().
 * Next.js only forwards request headers to RSC when they are set on
 * `NextResponse.next({ request: { headers } })` — a response header would
 * never reach the layout. Only the pathname is forwarded — never query
 * strings, so no PII lands in metadata resolution.
 */
function withPathname(req: NextRequest, res: NextResponse): NextResponse {
  const headers = new Headers(req.headers);
  headers.set("x-rk-pathname", req.nextUrl.pathname);
  res.headers.set("x-rk-pathname", req.nextUrl.pathname); // debuggability in the browser
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/|api/webhooks|favicon.ico).*)"],
};
