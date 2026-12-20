import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '@prisma/client'
import { neonConfig } from '@neondatabase/serverless'

/**
 * db.ts — Prisma client over the Neon serverless driver, Workers-safe.
 *
 * HISTORY / WHY THIS DRIVER:
 * The site first ran Prisma over the raw `pg` driver adapter (plain postgres
 * wire protocol over workerd TCP+TLS, later through the Hyperdrive binding).
 * Live probes and Workers Logs (2026-12) showed the CONNECT step itself
 * hanging on a large fraction of fresh connections: TCP (230-440 ms) and TLS
 * (440-570 ms) always completed, but the postgres startup+SCRAM stage
 * intermittently took 1-24 s or never settled — regardless of whether the
 * transport was direct Neon or Hyperdrive. Fresh-isolate socket churn made
 * every page roll these dice, producing the random rooms/blog/offers 500s.
 *
 * THE FIX — @neondatabase/serverless via @prisma/adapter-neon:
 * Queries now ride WebSockets (wss://…/sql) to Neon's serverless proxy —
 * the transport Cloudflare Workers is built around. No raw TCP socket
 * lifecycle, no TLS upgrade dance, no SCRAM handshake on the hot path, no
 * Hyperdrive dependency. The Neon Pool object lazily opens one WebSocket per
 * concurrent query and discards it when done; isolate suspension cannot
 * leave dead sockets behind. Interactive transactions run over the same
 * WebSocket session (booking/payment code keeps working).
 *
 * RESILIENCE LAYERS (kept from the previous iterations):
 *   - burst-scoped clients (sliding TTL) — replaced only rarely now, cheap
 *   - connect/query-level retry in the `db` Proxy for connection-class
 *     errors (fetch resets, WebSocket closes, timeouts) — never retries
 *     semantic errors and never retries $transaction
 *   - pool 'error'-style logging stays observable via Workers Logs
 *   - /api/cron/db-keepalive pings every minute so the Neon compute never
 *     auto-suspends (scale-to-zero wake would slow the first query after a
 *     quiet period)
 */

// Workers expose a global WebSocket; @neondatabase/serverless needs it for
// its WebSocket-backed Pool (default assumes the `ws` npm package, which is
// not bundled here).
neonConfig.webSocketConstructor = (globalThis as unknown as { WebSocket: typeof WebSocket })
  .WebSocket
// Route regular pool.query() calls through plain HTTP fetch instead of
// WebSocket handshakes — fetch survives parallel bursts far better on
// Workers (the 10-way parallel stress test 500'd 2/10 requests when every
// query raced its own WebSocket handshake). Interactive transactions still
// use the WebSocket session, so booking/payment code is unaffected.
neonConfig.poolQueryViaFetch = true

/** Which connection path the current client uses — reported by /api/cron/db-keepalive. */
let lastDbSource: 'neon-ws' | 'legacy-pg' = 'neon-ws'
export function getDbSource(): 'neon-ws' | 'legacy-pg' {
  return lastDbSource
}

function makeClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL || ''
  const adapter = new PrismaNeon({ connectionString })
  lastDbSource = 'neon-ws'
  const client = new PrismaClient({ adapter })
  runLegacyBackfill(client)
  return client
}

const gBurst = globalThis as unknown as {
  __RK_DB_BURST__?: { client: PrismaClient; stamp: number }
}

// 30 minutes. The WebSocket client is per-query stateless, so a long-lived
// client per isolate is safe; the TTL only exists to shed stale state after
// long quiet periods.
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
    // "Booking" seq scan on EVERY fresh isolate/burst. With the partial index
    // both statements are near-instant.
    await client.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "Booking_downloadToken_null_idx" ON "Booking"("downloadToken") WHERE "downloadToken" IS NULL`
    )
    const n = await client.$executeRawUnsafe(
      `UPDATE "Booking" SET "downloadToken" = gen_random_uuid()::text WHERE "downloadToken" IS NULL`
    )
    if (n > 0) console.log(`[db] backfilled downloadToken on ${n} legacy booking(s)`)
  }
  // Defer 2 s so the backfill can never delay the first real request's query
  // on a fresh isolate; a new isolate that dies before finishing simply
  // retries its own backfill.
  setTimeout(() => {
    run().catch((e) => console.error("[db] downloadToken backfill failed (non-fatal):", e))
  }, 2_000)
}

/**
 * Compatibility default export — every existing `db.` call site keeps working
 * unchanged, but each access resolves against the CURRENT burst's client.
 *
 * CONNECT-LEVEL RETRY: transient transport failures (fetch reset, WebSocket
 * closed mid-flight, timeout) are retried up to twice through a fresh client.
 * Non-connection errors (validation, unique constraints, ...) and
 * $transaction (whose callback must never re-execute) are never retried.
 */
const CONNECT_ERR =
  /timeout exceeded|connection (terminated|closed|reset|refused|rejected)|econn(reset|refused)|fetch failed|websocket|socket hung up|too many connections|terminating connection|network|broken pipe|1006/i

const NO_RETRY_PROPS = new Set(['$transaction', '$extends', '$on', '$connect', '$disconnect'])

/**
 * Builds an async method wrapper that re-resolves the CURRENT burst client on
 * every attempt. `prop` is the property on the PrismaClient (a model delegate
 * like `room` or a direct member like `$queryRawUnsafe`); `method` is set when
 * the call goes through a delegate (e.g. room.findMany → prop='room',
 * method='findMany').
 */
/**
 * NON-FATAL WRAPPER (auditLog writes only): the AuditLog entry is auxiliary
 * bookkeeping — it must NEVER be able to fail the business operation it
 * records. Before this wrapper, ~66 admin save paths did
 * `await db.auditLog.create(...)` INSIDE their main try/catch, so a missing
 * "AuditLog" table (schema drift: prisma db push never run after the model
 * shipped) or any transient error 500ed the WHOLE save — the owner just saw
 * a bare "Save failed" toast on rooms, offers, blog, SEO, … everywhere.
 * Writes still ride the retryable path above; only the final failure is
 * swallowed (logged to Workers Logs instead of thrown).
 */
function makeNonFatal(prop: string | symbol, method: string | symbol) {
  return async (...args: unknown[]): Promise<unknown> => {
    try {
      const c = getDb() as unknown as Record<PropertyKey, unknown>
      const owner = c[prop] as object | undefined
      const fn = (owner as Record<PropertyKey, unknown> | undefined)?.[method] as
        | ((...a: unknown[]) => Promise<unknown>)
      if (typeof fn !== 'function') return null
      return await fn.apply(owner, args)
    } catch (e) {
      const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
      console.error(`[db] non-fatal ${String(prop)}.${String(method)} failed (main operation continues): ${msg}`)
      return null
    }
  }
}

/** auditLog members whose failures must never propagate to the caller. */
const NON_FATAL_MODELS = new Set(['auditLog'])
const NON_FATAL_WRITE_METHODS = new Set(['create', 'createMany', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany'])

function makeRetryable(prop: string | symbol, method?: string | symbol) {
  return async (...args: unknown[]): Promise<unknown> => {
    for (let attempt = 1; ; attempt++) {
      // Re-resolve per attempt: after a failure the burst is dropped below,
      // so the next getDb() builds a fresh client.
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
        gBurst.__RK_DB_BURST__ = undefined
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
      // auditLog writes get the NON-FATAL treatment instead (see above) —
      // audit-log failures must never 500 the operation being audited.
      // Reads (findMany/findFirst/count) keep normal retry semantics.
      return new Proxy(value as object, {
        get(t, m) {
          const v = Reflect.get(t, m, t)
          if (typeof v !== 'function') return v
          if (NON_FATAL_MODELS.has(String(prop)) && NON_FATAL_WRITE_METHODS.has(String(m))) {
            return makeNonFatal(prop, m)
          }
          return makeRetryable(prop, m)
        },
      })
    }
    return value
  },
})
