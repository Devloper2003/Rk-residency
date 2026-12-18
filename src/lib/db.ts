import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'
import pg from 'pg'
import { getCloudflareContext } from '@opennextjs/cloudflare'

/**
 * db.ts — Prisma client over the pg driver adapter, Workers-safe.
 *
 * Why the adapter: the site runs on Cloudflare Workers (workerd via OpenNext).
 * Workers cannot execute Prisma's compiled Rust query engine binary, but they
 * DO run the pg driver adapter (plain postgres wire protocol over
 * nodejs_compat TCP). The adapter works identically on Node, so one codebase
 * serves both platforms.
 *
 * WHY NOT A SINGLE GLOBAL CLIENT (the old Vercel pattern):
 * Cloudflare Workers suspend/evict isolates between requests. When that
 * happens, the sockets inside a long-lived pg Pool die silently. The next
 * request that reuses the cached global client then either
 *   - throws instantly (fast 500 in ~100 ms), or
 *   - hangs until some socket timeout (slow 500 after 10-30 s), or
 *   - succeeds if the isolate happens to be fresh (slow 200 after cold start).
 * That is exactly the intermittent "mostly pages 500 / analytics unable to
 * load" behaviour observed after the Cloudflare migration.
 *
 * THE FIX — burst-scoped clients:
 * A fresh PrismaClient (and its own 1-2 socket Pool) is created per "burst".
 * A burst is a sliding 25 s window of activity: continuous traffic keeps one
 * healthy client (sockets stay alive while the isolate is awake and serving),
 * and after >25 s of quiet the next request transparently gets a brand-new
 * client with brand-new sockets. Call sites keep importing `db` as before —
 * `db` is a Proxy that resolves every property access against the current
 * burst's client, so no call site had to change (81 files use it).
 *
 * Pool tuning: tiny pool (max 1), 3.5 s connect timeout (fail fast instead of
 * hanging a whole render), 60 s idle timeout (Neon's pooler closes idle
 * connections anyway).
 *
 * COLD-START note: Neon free tier suspends the compute after ~5 min idle and
 * Hyperdrive cannot wake a suspended origin in time — the first connect after
 * a quiet period then exceeds even the 3.5 s budget and the request fails.
 * /api/cron/db-keepalive (fired every 3 min by a cron trigger in
 * wrangler.jsonc) pings SELECT 1 so Neon never sleeps and the Hyperdrive
 * origin pool stays warm.
 */

/** Which connection path the current pool uses — reported by /api/cron/db-keepalive. */
let lastDbSource: 'hyperdrive' | 'direct' = 'direct'
export function getDbSource(): 'hyperdrive' | 'direct' {
  return lastDbSource
}

function makeClient(): PrismaClient {
  // TEMP DIAGNOSIS (2026-12): prefer the DIRECT Neon pooler URL and fall back
  // to Hyperdrive. Logs show fresh connects hang ~50% of the time THROUGH
  // Hyperdrive (pg "timeout exceeded when trying to connect"), even with a
  // 1-min keepalive ping, while the direct pooler path was rock-stable on
  // Vercel and the early Workers deploys. If the direct path is stable here,
  // the Hyperdrive config's ORIGIN URL (set in the dashboard) is the culprit —
  // most likely the non-pooler Neon endpoint, whose compute accepts new
  // connections slowly. Flip the order back once the origin is fixed.
  const hd = process.env.DATABASE_URL ? null : hyperdriveUrl()
  const connectionString = process.env.DATABASE_URL || hd || ''
  lastDbSource = hd ? 'hyperdrive' : 'direct'
  // Explicit Pool instead of config: pg.Pool emits a Node-style 'error' event
  // whenever an idle/background client dies (socket closed by Hyperdrive or
  // Neon, failed connect, etc.). Without a listener, workerd treats it as an
  // unhandled exception and kills the whole request with "error code: 1101".
  // The handler marks the burst unhealthy so the very next db access gets a
  // fresh pool instead (self-healing).
  const pool = new pg.Pool({
    connectionString,
    // max 1: fresh parallel connects (2+ sockets opened at once on a brand-new
    // pool) are the flaky operation on workerd+Hyperdrive — single-socket
    // connects settle in <300 ms reliably (keepalive pings: 13-350 ms). One
    // socket per pool serializes everything behind ONE connect; the retry
    // wrapper below recovers the rare hang. The deferred+indexed backfill no
    // longer competes for a slot, so 1 is safe again.
    max: 1,
    // Probes (2026-12) pinned the flakiness to the POSTGRES protocol stage:
    // TCP 230-440 ms and TLS 440-570 ms are always fine, but startup+SCRAM on
    // a fresh connection intermittently takes 1-8 s (Neon pooler backend
    // setup) — and occasionally longer, which is what the retries cover.
    // 8 s lets a slow-but-alive connect succeed instead of being killed at
    // 3.5 s and retried from scratch.
    connectionTimeoutMillis: 8_000,
    // Keep the socket alive longer between quiet spells — fewer fresh
    // connects means fewer chances to hit the slow SCRAM path. Dead sockets
    // are still handled: pool 'error' discards the client and the retry
    // wrapper re-runs the query on a fresh connect.
    idleTimeoutMillis: 240_000,
  })
  pool.on('error', (err) => {
    const g = globalThis as unknown as { __RK_POOL_ERRS__?: number }
    g.__RK_POOL_ERRS__ = (g.__RK_POOL_ERRS__ ?? 0) + 1
    console.error('[db] pg pool client error (client discarded, pool kept):', err?.message)
    // Deliberately NO burst replacement here: pg.Pool discards the dead client
    // itself and the next pool.connect() opens a fresh socket. Replacing the
    // whole pool (the old behaviour) piled up half-open sockets per isolate
    // until the Hyperdrive per-isolate connection quota was exhausted — every
    // further connect then failed instantly (the 500/1101 cascade).
  })
  const adapter = new PrismaPg(pool)
  return new PrismaClient({ adapter })
}

/**
 * Hyperdrive fast path (optional): when a HYPERDRIVE binding exists, use its
 * pre-pooled connectionString instead of raw TCP to Neon. Hyperdrive keeps
 * warm connections to the database outside the isolate, which removes the
 * per-burst TCP+TLS+SCRAM cold connect (2-10 s from Workers) entirely.
 * To enable: create the Hyperdrive config in the dashboard (Workers & Pages
 * -> Hyperdrive -> Create, paste the same Neon DATABASE_URL), then add to
 * wrangler.jsonc:
 *   "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<config-id>" }]
 * Everything here picks it up automatically on the next deploy.
 */
function hyperdriveUrl(): string | null {
  // During `next build`, OpenNext exposes a build-time binding context where
  // the Hyperdrive LOCAL emulator requires a local Postgres connection string
  // we don't have (and don't need — every page is force-dynamic). Touching the
  // binding there crashes the build with an unhandledRejection, so bail out
  // during the build phase and fall back to process.env.DATABASE_URL.
  if (process.env.NEXT_PHASE === 'phase-production-build') return null
  try {
    const env = (getCloudflareContext() as unknown as {
      env?: { HYPERDRIVE?: { connectionString?: string } }
    }).env
    const cs = env?.HYPERDRIVE?.connectionString
    return typeof cs === 'string' && cs.length > 0 ? cs : null
  } catch {
    // Not inside a request context (module init, plain Node scripts) — fall
    // back to process.env.DATABASE_URL.
    return null
  }
}

const gBurst = globalThis as unknown as {
  __RK_DB_BURST__?: { client: PrismaClient; stamp: number }
}

// 30 minutes. ONE pool per isolate for as long as possible: replacing the
// pool opened new sockets while the old ones lingered, exhausting the
// Hyperdrive per-isolate connection quota and cascading into instant connect
// failures + 1101 isolate aborts. pg.Pool already self-heals: idle sockets
// close after idleTimeoutMillis and the next query opens a fresh one.
const BURST_TTL_MS = 1_800_000

/** Returns the current burst's healthy PrismaClient (creates one if stale). */
export function getDb(): PrismaClient {
  const now = Date.now()
  const burst = gBurst.__RK_DB_BURST__
  if (burst && now - burst.stamp < BURST_TTL_MS) {
    burst.stamp = now // sliding window — continuous traffic reuses one client
    return burst.client
  }
  const client = makeClient()
  gBurst.__RK_DB_BURST__ = { client, stamp: now }
  runLegacyBackfill(client)
  return client
}

/**
 * One-time per-process backfill: bookings created before the downloadToken
 * column shipped have a NULL token. Those rows are the only ones still
 * reachable without a token (legacy grace), and the doc/abandon gates rely on
 * tokens existing for NEW rows. Fill the gap lazily (first DB use in any
 * process) so every legacy row also gets a token and the NULL-legacy path
 * disappears over time. gen_random_uuid() is built into PostgreSQL 13+, which
 * Neon runs, so no extension is needed. Idempotent — safe to re-run.
 */
const gBackfill = globalThis as unknown as { __RK_TOKEN_BACKFILL__?: boolean }
function runLegacyBackfill(client: PrismaClient): void {
  if (gBackfill.__RK_TOKEN_BACKFILL__) return
  gBackfill.__RK_TOKEN_BACKFILL__ = true
  const run = async () => {
    // Partial index first: without it the NULL-token UPDATE below is a full
    // "Booking" seq scan on EVERY fresh isolate/burst, hogging a pool slot for
    // seconds (the other cause of the 3.5 s-timeout 500s). With the partial
    // index both statements are near-instant.
    await client.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "Booking_downloadToken_null_idx" ON "Booking"("downloadToken") WHERE "downloadToken" IS NULL`
    )
    const n = await client.$executeRawUnsafe(
      `UPDATE "Booking" SET "downloadToken" = gen_random_uuid()::text WHERE "downloadToken" IS NULL`
    )
    if (n > 0) console.log(`[db] backfilled downloadToken on ${n} legacy booking(s)`)
  }
  // Defer 2 s so the backfill can never grab a pool slot before the first
  // real request's query on a fresh isolate (self-heals via the catch below;
  // a new isolate that dies before finishing simply retries its own backfill).
  setTimeout(() => {
    run().catch((e) => console.error("[db] downloadToken backfill failed (non-fatal):", e))
  }, 2_000)
}

/**
 * Compatibility default export — every existing `db.` call site keeps working
 * unchanged, but each access resolves against the CURRENT burst's client, so
 * a request landing on a suspended-and-resumed isolate can never touch a dead
 * socket pool.
 *
 * CONNECT-LEVEL RETRY: live diagnostics (2026-12) showed the first connect
 * attempt of a fresh pool/burst hangs ~50% of the time (pg's "timeout
 * exceeded when trying to connect" at connectionTimeoutMillis, even THROUGH
 * Hyperdrive) and the very next attempt succeeds in <1 s — the classic
 * "page 500s at 3.5 s, immediate retry 200" pattern. So instead of surfacing
 * that failure to the page, method calls through the proxy classify the
 * error and, for connection-class failures only, drop the sick burst client
 * and retry on a brand-new pool (up to 2 retries). Non-connection errors
 * (validation, unique constraints, ...) and $transaction (whose callback
 * must never re-execute) are never retried.
 */
const CONNECT_ERR =
  /timeout exceeded|connection (terminated|closed|reset|refused|rejected)|econn(reset|refused)|pool error|too many connections|terminating connection|socket|network|broken pipe/i

const NO_RETRY_PROPS = new Set(['$transaction', '$extends', '$on', '$connect', '$disconnect'])

/**
 * Builds an async method wrapper that re-resolves the CURRENT burst client on
 * every attempt. `prop` is the property on the PrismaClient (a model delegate
 * like `room` or a direct member like `$queryRawUnsafe`); `method` is set when
 * the call goes through a delegate (e.g. room.findMany → prop='room',
 * method='findMany').
 */
function makeRetryable(prop: string | symbol, method?: string | symbol) {
  return async (...args: unknown[]): Promise<unknown> => {
    for (let attempt = 1; ; attempt++) {
      // Re-resolve per attempt: after a failure the burst is dropped below,
      // so the next getDb() builds a fresh pool with fresh sockets.
      const c = getDb() as unknown as Record<PropertyKey, unknown>
      const owner = (method === undefined ? c : (c[prop] as object | undefined)) as object | undefined
      const raw = method === undefined ? c[prop] : (owner as Record<PropertyKey, unknown> | undefined)?.[method]
      const fn = raw as (...a: unknown[]) => Promise<unknown>
      try {
        if (typeof fn !== 'function') {
          throw new Error(`[db] ${String(prop)}${method ? `.${String(method)}` : ''} is not a function`)
        }
        return await fn.apply(owner ?? c, args)
      } catch (e) {
        const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
        if (attempt >= 3 || !CONNECT_ERR.test(msg)) throw e
        console.error(`[db] retry ${attempt}/2 after: ${msg}`)
        // NO burst replacement: the SAME pool is reused — pg discards the
        // failed/timed-out client internally, so the next attempt opens one
        // fresh socket. (Dropping the pool here multiplied sockets per
        // isolate and tripped the Hyperdrive connection quota.)
        await new Promise((r) => setTimeout(r, attempt === 1 ? 50 : 150))
      }
    }
  }
}

export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getDb()
    const value = Reflect.get(client as unknown as object, prop, client)

    if (typeof value === 'function') {
      if (NO_RETRY_PROPS.has(String(prop))) {
        return (value as (...a: unknown[]) => unknown).bind(client)
      }
      return makeRetryable(prop)
    }
    if (value && typeof value === 'object') {
      // Prisma model delegate (db.room, db.booking, db.siteSetting, ...) —
      // hand back a proxy whose function members get the same retry
      // treatment; non-function members pass through untouched.
      return new Proxy(value as object, {
        get(t, m) {
          const v = Reflect.get(t, m, t)
          if (typeof v !== 'function') return v
          return makeRetryable(prop, m)
        },
      })
    }
    return value
  },
})
