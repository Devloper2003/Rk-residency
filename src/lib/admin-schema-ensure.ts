/**
 * admin-schema-ensure.ts — self-healing DB schema for admin-critical tables.
 *
 * WHY THIS EXISTS:
 * The admin panel kept showing bare "Save failed" / "Audit failed" toasts
 * while every READ degraded gracefully. Root cause pattern: schema drift —
 * models/columns added to prisma/schema.prisma (AuditLog, MediaAsset in
 * 135c772; SeoMeta, RedirectRule, BlogPost.coverAlt in the SEO batches)
 * only reach the production database when someone runs `prisma db push`.
 * Reads swallow the missing-table error and show defaults, but WRITES
 * (upsert/create) throw — so every admin save path dies with no clue why.
 *
 * WHAT THIS DOES (idempotent, once per isolate, on the first admin request):
 *   1. PROBE information_schema for the admin-critical tables/columns.
 *      Fully synced → return immediately (one cheap query, no DDL).
 *   2. Anything missing → run CREATE TABLE IF NOT EXISTS / ADD COLUMN IF
 *      NOT EXISTS / CREATE INDEX IF NOT EXISTS DDL that mirrors
 *      prisma/schema.prisma EXACTLY for those objects. Every statement is
 *      individually guarded — a failure is logged, never thrown.
 *
 * A later `prisma db push` stays the source of truth: on a DB that this
 * module already healed, db push becomes a no-op; on a DB with any other
 * drift, db push reconciles it properly.
 */
import { db } from "@/lib/db";

/** Truncate an unknown error into a short, actionable string. */
export function errReason(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.replace(/\s+/g, " ").trim().slice(0, 140) || "unknown error";
}

/** (table, column) pairs that must exist for every admin save path to work. */
const REQUIRED_COLUMNS: ReadonlyArray<readonly [string, string]> = [
  // AuditLog — written by EVERY admin mutation (auditLog.create)
  ["AuditLog", "id"], ["AuditLog", "adminId"], ["AuditLog", "action"], ["AuditLog", "entity"],
  ["AuditLog", "entityId"], ["AuditLog", "details"], ["AuditLog", "ipAddress"], ["AuditLog", "createdAt"],
  // MediaAsset — media library uploads + audit "image alt" checks
  ["MediaAsset", "id"], ["MediaAsset", "filename"], ["MediaAsset", "alt"], ["MediaAsset", "contentHash"],
  ["MediaAsset", "mimeType"], ["MediaAsset", "data"], ["MediaAsset", "size"], ["MediaAsset", "createdAt"],
  // SeoMeta — SEO Manager page overrides
  ["SeoMeta", "id"], ["SeoMeta", "pageKey"], ["SeoMeta", "seoTitle"], ["SeoMeta", "metaDescription"],
  ["SeoMeta", "focusKeyword"], ["SeoMeta", "secondaryKeywords"], ["SeoMeta", "customH1"],
  ["SeoMeta", "canonicalUrl"], ["SeoMeta", "robotsIndex"], ["SeoMeta", "robotsFollow"],
  ["SeoMeta", "ogTitle"], ["SeoMeta", "ogDescription"], ["SeoMeta", "ogImage"],
  ["SeoMeta", "twitterImage"], ["SeoMeta", "imageAltText"], ["SeoMeta", "createdAt"], ["SeoMeta", "updatedAt"],
  // RedirectRule — SEO Manager → Redirects + middleware
  ["RedirectRule", "id"], ["RedirectRule", "sourcePath"], ["RedirectRule", "targetPath"],
  ["RedirectRule", "statusCode"], ["RedirectRule", "isActive"], ["RedirectRule", "notes"],
  ["RedirectRule", "createdAt"], ["RedirectRule", "updatedAt"],
  // BlogPost.coverAlt — blog editor cover-image alt (added late to schema)
  ["BlogPost", "coverAlt"],
];

/**
 * DDL mirroring prisma/schema.prisma exactly (Prisma generates cuid ids and
 * @updatedAt values CLIENT-SIDE, so only @default(now()) gets a DB default).
 * Applied only when the probe above finds something missing.
 */
const HEAL_DDL: ReadonlyArray<string> = [
  `CREATE TABLE IF NOT EXISTS "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "details" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "adminId" TEXT`,
  `ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "entityId" TEXT`,
  `ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "details" TEXT`,
  `ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "ipAddress" TEXT`,
  `CREATE INDEX IF NOT EXISTS "AuditLog_adminId_idx" ON "AuditLog"("adminId")`,

  `CREATE TABLE IF NOT EXISTS "MediaAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "filename" TEXT NOT NULL,
    "alt" TEXT,
    "contentHash" TEXT,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `ALTER TABLE "MediaAsset" ADD COLUMN IF NOT EXISTS "alt" TEXT`,
  `ALTER TABLE "MediaAsset" ADD COLUMN IF NOT EXISTS "contentHash" TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "MediaAsset_filename_key" ON "MediaAsset"("filename")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "MediaAsset_contentHash_key" ON "MediaAsset"("contentHash")`,

  `CREATE TABLE IF NOT EXISTS "SeoMeta" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pageKey" TEXT NOT NULL,
    "seoTitle" TEXT,
    "metaDescription" TEXT,
    "focusKeyword" TEXT,
    "secondaryKeywords" TEXT,
    "customH1" TEXT,
    "canonicalUrl" TEXT,
    "robotsIndex" BOOLEAN NOT NULL DEFAULT true,
    "robotsFollow" BOOLEAN NOT NULL DEFAULT true,
    "ogTitle" TEXT,
    "ogDescription" TEXT,
    "ogImage" TEXT,
    "twitterImage" TEXT,
    "imageAltText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "seoTitle" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "metaDescription" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "focusKeyword" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "secondaryKeywords" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "customH1" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "canonicalUrl" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "ogTitle" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "ogDescription" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "ogImage" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "twitterImage" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "imageAltText" TEXT`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "robotsIndex" BOOLEAN NOT NULL DEFAULT true`,
  `ALTER TABLE "SeoMeta" ADD COLUMN IF NOT EXISTS "robotsFollow" BOOLEAN NOT NULL DEFAULT true`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "SeoMeta_pageKey_key" ON "SeoMeta"("pageKey")`,

  `CREATE TABLE IF NOT EXISTS "RedirectRule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sourcePath" TEXT NOT NULL,
    "targetPath" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL DEFAULT 301,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `ALTER TABLE "RedirectRule" ADD COLUMN IF NOT EXISTS "notes" TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "RedirectRule_sourcePath_key" ON "RedirectRule"("sourcePath")`,

  // Late-added nullable column on the existing BlogPost table (cover-image alt).
  `ALTER TABLE "BlogPost" ADD COLUMN IF NOT EXISTS "coverAlt" TEXT`,
];

let ensurePromise: Promise<boolean> | null = null;

/**
 * Idempotent per-isolate schema check. Resolves true when the schema is
 * confirmed/healed, false when the DB was unreachable (caller proceeds
 * anyway — everything here is best-effort and must never throw).
 */
export function ensureAdminSchema(): Promise<boolean> {
  if (!ensurePromise) {
    ensurePromise = probeAndHeal().finally(() => {
      // Cache the result for this isolate's lifetime; a healed DB never
      // needs this again, and a failed probe retries on the next isolate.
    });
  }
  return ensurePromise;
}

async function probeAndHeal(): Promise<boolean> {
  try {
    const columns = await db.$queryRawUnsafe<{ table_name: string; column_name: string }[]>(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN ('AuditLog','MediaAsset','SeoMeta','RedirectRule','BlogPost')`
    );
    const have = new Set(columns.map((r) => `${r.table_name}.${r.column_name}`));
    const missing = REQUIRED_COLUMNS.filter(([t, c]) => !have.has(`${t}.${c}`));
    if (missing.length === 0) return true; // fully synced — no DDL needed
    console.warn(`[admin-schema-ensure] missing ${missing.length} column(s) (e.g. ${missing.slice(0, 4).map(([t, c]) => `${t}.${c}`).join(", ")}) — healing`);
  } catch (e) {
    // DB unreachable — DDL would fail too; retry on the next isolate.
    console.error("[admin-schema-ensure] probe failed:", errReason(e));
    ensurePromise = null; // allow a retry on the next admin request
    return false;
  }
  let failed = 0;
  for (const stmt of HEAL_DDL) {
    try {
      await db.$executeRawUnsafe(stmt);
    } catch (e) {
      failed++;
      console.error(`[admin-schema-ensure] DDL failed: ${stmt.slice(0, 80)}… → ${errReason(e)}`);
    }
  }
  if (failed > 0) ensurePromise = null; // partial heal — retry next request
  return failed === 0;
}
