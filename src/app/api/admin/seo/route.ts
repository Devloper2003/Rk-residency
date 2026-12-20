/**
 * /api/admin/seo — SEO Manager API.
 *
 * GET   → every manageable page (static registry + live rooms/blog/offers/
 *         experiences/locations) merged with its saved SeoMeta row, plus
 *         Global SEO values and Schema toggles.
 * POST  → { action: "page"   , pageKey, fields }  upsert SeoMeta (14 fields)
 *         { action: "schema" , key, enabled }    schema toggle (SiteSetting)
 *         { action: "global" , key, value }      meta_title/meta_description/og_image_url
 * DELETE→ ?pageKey=… reset a page back to its code defaults (row deleted).
 *
 * Auth: verifyAdmin (same pattern as every /api/admin/* route) + AuditLog.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAdmin } from "@/lib/admin-auth";
import { SEO_PAGES, dynamicSeoPage, EXPERIENCE_SLUGS, type SeoPageDef } from "@/lib/seo-pages";
import { getAllSeoMeta, getSchemaToggles, getGlobalSeo, setSchemaToggle, SCHEMA_TOGGLE_KEYS } from "@/lib/seo-manager";
import { errReason } from "@/lib/admin-schema-ensure";

export const dynamic = "force-dynamic";

const GLOBAL_SEO_KEYS = ["meta_title", "meta_description", "og_image_url"] as const;

/** Build the FULL page list: static registry + live dynamic entities.
 *
 *  DEGRADE-INDEPENDENTLY: each live query is wrapped separately. If rooms,
 *  blog, offers or locations hiccup (Neon blip, cold compute, transient
 *  transport failure), the SEO Manager must STILL open — the admin gets the
 *  full static registry plus every group that loaded, and the response
 *  carries a `degraded` list so the UI can say exactly what is missing.
 *  A 500 here used to leave the admin tab on an infinite spinner.
 */
async function collectPages(): Promise<{ pages: SeoPageDef[]; degraded: string[] }> {
  const degraded: string[] = [];
  const safe = async <T,>(label: string, run: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await run();
    } catch (e) {
      degraded.push(label);
      console.error(`[/api/admin/seo] ${label} query failed (degraded):`, e);
      return fallback;
    }
  };

  const [rooms, posts, offers, locationRows] = await Promise.all([
    safe("rooms", () =>
      db.room.findMany({ select: { slug: true, name: true, description: true, imageUrls: true, updatedAt: true } }), []),
    safe("blog", () =>
      db.blogPost.findMany({ select: { slug: true, title: true, excerpt: true, imageUrl: true, published: true, status: true, publishedAt: true } }), []),
    safe("offers", () =>
      db.offer.findMany({ where: { validUntil: { gte: new Date() } }, select: { slug: true, title: true, tagline: true, description: true, imageUrl: true } }), []),
    safe("locations", () =>
      db.seoMeta.findMany({ where: { pageKey: { startsWith: "location:" } }, select: { pageKey: true } }), []),
  ]);

  const roomPages = rooms.map((r) =>
    dynamicSeoPage({
      kind: "room", slug: r.slug, label: r.name, path: `/rooms/${r.slug}`,
      defaultTitle: r.name, defaultDescription: r.description,
      defaultImage: (() => { try { return JSON.parse(r.imageUrls)[0]; } catch { return undefined; } })(),
      defaultH1: r.name,
    })
  );
  const blogPages = posts.map((p) =>
    dynamicSeoPage({
      kind: "blog", slug: p.slug, label: p.title, path: `/blog/${p.slug}`,
      defaultTitle: p.title, defaultDescription: p.excerpt,
      defaultImage: p.imageUrl || undefined, defaultH1: p.title, article: true,
    })
  );
  const offerPages = offers.map((o) =>
    dynamicSeoPage({
      kind: "offer", slug: o.slug, label: o.title, path: `/offers/${o.slug}`,
      defaultTitle: o.title, defaultDescription: o.tagline || o.description,
      defaultImage: o.imageUrl || undefined, defaultH1: o.title,
    })
  );
  const experiencePages = EXPERIENCE_SLUGS.map((slug) => {
    const label = slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    return dynamicSeoPage({
      kind: "experience", slug, label, path: `/experiences/${slug}`,
      defaultTitle: `${label} — Darshan Guide | RK Residency`,
      defaultDescription: `Timings, history and darshan tips for ${label}, Vrindavan — from RK Residency, Kailash Nagar.`,
      defaultH1: label,
    });
  });
  // Location landing pages exist as soon as their SeoMeta row exists
  // (created from Admin → SEO Manager → Locations).
  const locationPages = locationRows.map((row) => {
    const slug = row.pageKey.slice("location:".length);
    const label = slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    return dynamicSeoPage({
      kind: "location", slug, label, path: `/location/${slug}`,
      defaultTitle: `${label} — Stays near ${label} | RK Residency`,
      defaultDescription: `RK Residency near ${label}, Vrindavan — a peaceful, family-friendly stay with satvik dining and darshan assistance.`,
      defaultH1: label,
    });
  });

  const pages: SeoPageDef[] = [...SEO_PAGES, ...roomPages, ...blogPages, ...offerPages, ...experiencePages, ...locationPages];
  return { pages, degraded };
}

/** GET — full SEO Manager state. */
export async function GET(req: Request) {
  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const [collected, seoRows, global, schemaToggles] = await Promise.all([
      collectPages(),
      getAllSeoMeta(),
      getGlobalSeo(),
      getSchemaToggles(),
    ]);
    return NextResponse.json({
      pages: collected.pages.map((def) => ({ ...def, meta: seoRows.get(def.pageKey) || null })),
      global,
      schemaToggles,
      globalKeys: GLOBAL_SEO_KEYS,
      ...(collected.degraded.length ? { degraded: collected.degraded } : {}),
    });
  } catch (e) {
    console.error("[/api/admin/seo GET]", e);
    // Surface the WHY (truncated) so the admin error card is actionable
    // instead of a bare "Failed to load SEO data".
    const detail = e instanceof Error ? e.message.slice(0, 200) : "unknown error";
    return NextResponse.json({ error: `Failed to load SEO data: ${detail}` }, { status: 500 });
  }
}

/** POST — upsert page meta / schema toggle / global setting. */
export async function POST(req: Request) {
  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const action = body?.action;

    if (action === "page") {
      const pageKey = String(body.pageKey || "").trim();
      if (!pageKey) return NextResponse.json({ error: "pageKey required" }, { status: 400 });

      // Whitelisted, nullable fields — unknown keys are ignored.
      const fields = {
        seoTitle: strOrNull(body.seoTitle),
        metaDescription: strOrNull(body.metaDescription),
        focusKeyword: strOrNull(body.focusKeyword),
        secondaryKeywords: arrToJson(body.secondaryKeywords),
        customH1: strOrNull(body.customH1),
        canonicalUrl: strOrNull(body.canonicalUrl),
        robotsIndex: Boolean(body.robotsIndex),
        robotsFollow: Boolean(body.robotsFollow),
        ogTitle: strOrNull(body.ogTitle),
        ogDescription: strOrNull(body.ogDescription),
        ogImage: strOrNull(body.ogImage),
        twitterImage: strOrNull(body.twitterImage),
        imageAltText: strOrNull(body.imageAltText),
      };

      const meta = await db.seoMeta.upsert({
        where: { pageKey },
        update: fields,
        create: { pageKey, ...fields },
      });
      await db.auditLog.create({
        data: { adminId: admin.id, action: "SEO_META_SAVED", entity: "SeoMeta", entityId: pageKey, details: `SEO fields saved for ${pageKey}` },
      });
      return NextResponse.json({ ok: true, meta });
    }

    if (action === "schema") {
      const key = String(body.key || "");
      if (!(SCHEMA_TOGGLE_KEYS as readonly string[]).includes(key)) {
        return NextResponse.json({ error: "Unknown schema toggle" }, { status: 400 });
      }
      await setSchemaToggle(key, Boolean(body.enabled));
      await db.auditLog.create({
        data: { adminId: admin.id, action: "SEO_SCHEMA_TOGGLED", entity: "SiteSetting", entityId: key, details: `${key} = ${Boolean(body.enabled)}` },
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "global") {
      const key = String(body.key || "");
      if (!(GLOBAL_SEO_KEYS as readonly string[]).includes(key as (typeof GLOBAL_SEO_KEYS)[number])) {
        return NextResponse.json({ error: "Unknown global SEO key" }, { status: 400 });
      }
      const value = String(body.value ?? "");
      await db.siteSetting.upsert({
        where: { key },
        update: { value },
        create: {
          key,
          value,
          label: key === "meta_title" ? "Global SEO title" : key === "meta_description" ? "Global SEO description" : "Global social share image",
          category: "seo",
        },
      });
      await db.auditLog.create({
        data: { adminId: admin.id, action: "SEO_GLOBAL_SAVED", entity: "SiteSetting", entityId: key, details: `Global SEO "${key}" updated` },
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    console.error("[/api/admin/seo POST]", e);
    return NextResponse.json({ error: `Save failed: ${errReason(e)}` }, { status: 500 });
  }
}

/** DELETE — reset one page to code defaults (deletes only that override row). */
export async function DELETE(req: NextRequest) {
  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const pageKey = req.nextUrl.searchParams.get("pageKey");
  if (!pageKey) return NextResponse.json({ error: "pageKey required" }, { status: 400 });

  try {
    await db.seoMeta.delete({ where: { pageKey } });
    await db.auditLog.create({
      data: { adminId: admin.id, action: "SEO_META_RESET", entity: "SeoMeta", entityId: pageKey, details: `SEO overrides cleared for ${pageKey}` },
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true }); // nothing to delete — already default
  }
}

function strOrNull(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length ? t : null;
}

function arrToJson(v: unknown): string | null {
  if (Array.isArray(v)) {
    const arr = v.map((x) => String(x).trim()).filter(Boolean);
    return arr.length ? JSON.stringify(arr) : null;
  }
  if (typeof v === "string" && v.trim()) {
    // Accept comma-separated input from the editor.
    const arr = v.split(",").map((s) => s.trim()).filter(Boolean);
    return arr.length ? JSON.stringify(arr) : null;
  }
  return null;
}
