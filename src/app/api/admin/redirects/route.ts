/**
 * /api/admin/redirects — CRUD for RedirectRule (Admin → SEO Manager → Redirects).
 * GET list · POST create · PATCH update · DELETE remove. verifyAdmin + AuditLog.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAdmin } from "@/lib/admin-auth";
import { errReason } from "@/lib/admin-schema-ensure";

export const dynamic = "force-dynamic";

/** Normalize a path: ensure leading slash, strip trailing slash. */
function normPath(p: string): string {
  const clean = (p || "").trim();
  if (/^https?:\/\//i.test(clean)) return clean; // external targets pass through
  const withSlash = clean.startsWith("/") ? clean : `/${clean}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, "") || "/" : "/";
}

export async function GET(req: Request) {
  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rules = await db.redirectRule.findMany({ orderBy: [{ createdAt: "desc" }] });
  return NextResponse.json({ rules });
}

export async function POST(req: Request) {
  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const sourcePath = normPath(String(body.sourcePath || ""));
    const targetPath = normPath(String(body.targetPath || ""));
    const statusCode = Number(body.statusCode) === 302 ? 302 : 301;
    const notes = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim() : null;

    if (!sourcePath || sourcePath === "/") return NextResponse.json({ error: "A valid source path is required" }, { status: 400 });
    if (!targetPath) return NextResponse.json({ error: "A target path or URL is required" }, { status: 400 });
    if (sourcePath === targetPath) return NextResponse.json({ error: "Source and target must differ (that would be a loop)" }, { status: 400 });

    const exists = await db.redirectRule.findUnique({ where: { sourcePath } });
    if (exists) return NextResponse.json({ error: `A redirect for ${sourcePath} already exists` }, { status: 409 });

    const rule = await db.redirectRule.create({ data: { sourcePath, targetPath, statusCode, notes, isActive: true } });
    await db.auditLog.create({
      data: { adminId: admin.id, action: "REDIRECT_CREATED", entity: "RedirectRule", entityId: rule.id, details: `${statusCode} ${sourcePath} → ${targetPath}` },
    });
    return NextResponse.json({ ok: true, rule });
  } catch (e) {
    console.error("[/api/admin/redirects POST]", e);
    return NextResponse.json({ error: `Create failed: ${errReason(e)}` }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { id } = body as { id?: string };
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const data: { targetPath?: string; statusCode?: number; isActive?: boolean; notes?: string | null; sourcePath?: string } = {};
    if (typeof body.targetPath === "string") data.targetPath = normPath(body.targetPath);
    if (body.statusCode !== undefined) data.statusCode = Number(body.statusCode) === 302 ? 302 : 301;
    if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);
    if (body.notes !== undefined) data.notes = body.notes ? String(body.notes).trim() : null;
    if (typeof body.sourcePath === "string") data.sourcePath = normPath(body.sourcePath);

    const rule = await db.redirectRule.update({ where: { id }, data });
    await db.auditLog.create({
      data: { adminId: admin.id, action: "REDIRECT_UPDATED", entity: "RedirectRule", entityId: id, details: JSON.stringify(data) },
    });
    return NextResponse.json({ ok: true, rule });
  } catch (e) {
    console.error("[/api/admin/redirects PATCH]", e);
    return NextResponse.json({ error: `Update failed: ${errReason(e)}` }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  try {
    const rule = await db.redirectRule.delete({ where: { id } });
    await db.auditLog.create({
      data: { adminId: admin.id, action: "REDIRECT_DELETED", entity: "RedirectRule", entityId: id, details: `${rule.statusCode} ${rule.sourcePath} → ${rule.targetPath}` },
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true }); // already gone
  }
}
