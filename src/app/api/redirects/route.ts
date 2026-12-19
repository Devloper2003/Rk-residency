/**
 * /api/redirects — PUBLIC read-only list of active redirect rules.
 *
 * Consumed by src/middleware.ts: middleware runs on the edge runtime where
 * Prisma/Postgres is unavailable, so it fetches this small JSON list and
 * caches it in-memory for 5 minutes per isolate. The payload is tiny
 * (a handful of rows) and non-sensitive — the redirect behaviour is public
 * by definition (anyone can observe it by visiting the URLs).
 */
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rules = await db.redirectRule.findMany({
      where: { isActive: true },
      select: { sourcePath: true, targetPath: true, statusCode: true },
      orderBy: [{ updatedAt: "desc" }],
    });
    return NextResponse.json(
      { rules },
      // Short CDN cache + SWR so middleware picks up edits quickly.
      { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=240" } }
    );
  } catch (e) {
    console.error("[/api/redirects] error:", e);
    return NextResponse.json({ rules: [] }, { status: 200 }); // never block traffic
  }
}
