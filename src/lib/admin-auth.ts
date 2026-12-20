import crypto from "crypto";
import { db } from "@/lib/db";
import { ensureAdminSchema } from "@/lib/admin-schema-ensure";

const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || "rk-residency-change-in-prod";

/**
 * Verify the admin session token (HMAC-signed).
 * Reads `rk_admin_session` cookie OR `Authorization: Bearer <token>` header.
 * Returns the admin user or null.
 *
 * Also the self-heal chokepoint: EVERY /api/admin/* route calls verifyAdmin
 * first, so the once-per-isolate schema check runs before any read or write
 * can hit a drifted/missing table (missing SeoMeta/AuditLog tables used to
 * turn every admin save into a bare "Save failed" — see admin-schema-ensure.ts).
 */
export async function verifyAdmin(req: Request): Promise<{
  id: string;
  email: string;
  name: string;
  role: string;
} | null> {
  try {
    await ensureAdminSchema(); // never throws — internal catches only
    let token: string | undefined;
    const cookie = req.headers.get("cookie") || "";
    const match = cookie.match(/rk_admin_session=([^;]+)/);
    if (match) token = match[1];
    if (!token) {
      const auth = req.headers.get("authorization");
      if (auth?.startsWith("Bearer ")) token = auth.slice(7);
    }
    if (!token) return null;

    // Token format: <base64Payload>.<hmacSignature>
    const [payload, signature] = decodeURIComponent(token).split(".");
    if (!payload || !signature) return null;

    // Verify HMAC signature (prevents forgery)
    const expectedSignature = crypto
      .createHmac("sha256", SESSION_SECRET)
      .update(payload)
      .digest("hex");
    if (
      !crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
      )
    ) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(payload, "base64").toString("utf-8"));
    if (!decoded.expires || decoded.expires < Date.now()) return null;

    const admin = await db.adminUser.findUnique({ where: { id: decoded.id } });
    if (!admin) return null;
    return {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    };
  } catch {
    return null;
  }
}
