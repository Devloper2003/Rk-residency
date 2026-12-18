import { NextResponse } from "next/server";
import { db, getDbSource } from "@/lib/db";
import { verifyCronOrAdmin } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/db-keepalive — database warm-up ping, fired every 3 minutes
 * by a cron trigger in wrangler.jsonc (custom-worker.ts maps it here).
 *
 * Why it exists: the Neon free-tier compute auto-suspends after ~5 minutes
 * without activity, and Hyperdrive cannot wake a suspended origin inside the
 * 3.5 s connect budget — so the first request after a quiet period used to
 * fail with a 500 (the "rooms/blog/offers randomly 500" pattern). This ping
 * runs a trivial SELECT 1 every 3 minutes, which:
 *   1. resets Neon's idle timer so the compute never suspends, and
 *   2. keeps Hyperdrive's origin connection pool warm.
 *
 * Protected by CRON_SECRET like every other /api/cron/* route (the owner's
 * admin session is also accepted). The response reports the round-trip time
 * and whether the pool went through Hyperdrive or a direct connect — a cheap
 * production-side check that the HYPERDRIVE binding is actually resolving.
 * No secrets or connection details are ever included in the response.
 */
export async function GET(req: Request) {
  const auth = await verifyCronOrAdmin(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const t0 = Date.now();
  try {
    await db.$queryRawUnsafe("SELECT 1");
    return NextResponse.json({
      ok: true,
      ms: Date.now() - t0,
      src: getDbSource(),
      via: auth.via,
    });
  } catch (e) {
    // 503 (not 500) so monitoring can distinguish "DB unreachable" from an
    // app bug; the cron log already captures the same signal.
    return NextResponse.json(
      {
        ok: false,
        ms: Date.now() - t0,
        src: getDbSource(),
        error: e instanceof Error ? e.message : "db ping failed",
      },
      { status: 503 },
    );
  }
}
