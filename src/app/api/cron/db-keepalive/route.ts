import { NextResponse } from "next/server";
import { db, getDbSource } from "@/lib/db";
import { verifyCronOrAdmin } from "@/lib/cron-auth";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/db-keepalive — database warm-up ping, fired every 3 minutes
 * by a cron trigger in wrangler.jsonc (custom-worker.ts maps it here).
 *
 * Why it exists: the Neon free-tier compute auto-suspends after ~5 minutes
 * without activity, and Hyperdrive cannot wake a suspended origin inside the
 * 3.5 s connect budget — so the first request after a quiet period fails
 * with a 500 (the "rooms/blog/offers randomly 500" pattern). This ping runs
 * a trivial SELECT 1 every 3 minutes, which:
 *   1. resets Neon's idle timer so the compute never suspends, and
 *   2. keeps Hyperdrive's origin connection pool warm.
 *
 * AUTH: cron/admin callers (Authorization: Bearer CRON_SECRET or an admin
 * session) run unlimited. UNAUTHENTICATED pings are ALSO accepted — this is
 * deliberate: if CRON_SECRET is missing/mismatched on the worker, the cron's
 * self-fetch must still be able to warm the database (a 401 here used to
 * silently turn the whole keepalive cron into a no-op). The risk is capped:
 * an unauthenticated ping executes exactly `SELECT 1` — no data is read,
 * written or returned — and is rate-limited to 6/min per IP. Response leaks
 * nothing sensitive: only a boolean, the round-trip time, and whether the
 * pool went through Hyperdrive ("hyperdrive") or a direct connect ("direct").
 */
export async function GET(req: Request) {
  const auth = await verifyCronOrAdmin(req);
  let via: "cron" | "admin" | "public" = auth?.via ?? "public";

  if (!auth) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`db-keepalive:${ip}`, 6, 60_000)) {
      return NextResponse.json({ error: "Too many pings" }, { status: 429 });
    }
  }

  const t0 = Date.now();
  try {
    await db.$queryRawUnsafe("SELECT 1");
    return NextResponse.json({
      ok: true,
      ms: Date.now() - t0,
      src: getDbSource(),
      via,
    });
  } catch (e) {
    // 503 (not 500) so monitoring can distinguish "DB unreachable" from an
    // app bug; the cron log already captures the same signal.
    return NextResponse.json(
      {
        ok: false,
        ms: Date.now() - t0,
        src: getDbSource(),
        via,
        error: e instanceof Error ? e.message : "db ping failed",
      },
      { status: 503 },
    );
  }
}
