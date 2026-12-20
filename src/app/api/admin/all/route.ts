import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAdmin } from "@/lib/admin-auth";
import { payableNow } from "@/lib/payment-modes";
import { ensureRealReviews } from "@/lib/reviews-import";
import {
  SEO_KEYWORDS_CONTENT_KEY,
  SEO_KEYWORDS_LABEL,
  SEO_KEYWORDS_MAX_COUNT,
  SEO_KEYWORDS_PAGES_CONTENT_KEY,
  SEO_KEYWORDS_SECTION,
  SEO_KEYWORDS_TYPE,
  SEO_PAGES,
  parseKeywords,
  parsePageSets,
  serializePageSets,
} from "@/lib/seo-keywords";
import { getSeoKeywords } from "@/lib/seo-keywords.server";
import { errReason } from "@/lib/admin-schema-ensure";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/all?action=XXX
 * Consolidated admin GET endpoint — handles all admin read operations in one
 * compiled route file to reduce Turbopack compilation pressure.
 *
 * Actions: stats, analytics, bookings, rooms, offers, blog, reviews, content,
 * settings, theme, users, data (leads/messages/audit)
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "";
  const search = url.searchParams.get("search") || "";
  const status = url.searchParams.get("status") || "ALL";

  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    switch (action) {
      case "stats": {
        const allBookings = await db.booking.findMany({
          where: { status: { not: "CANCELLED" } },
          include: { room: true },
        });
        const totalBookings = allBookings.length;
        const cancelledBookings = await db.booking.count({ where: { status: "CANCELLED" } });
        const totalRevenue = allBookings.reduce((sum, b) => sum + b.totalAmount, 0);
        const bookedRoomNights = allBookings.reduce((sum, b) => sum + b.nights, 0);
        const totalRooms = await db.room.aggregate({ _sum: { totalCount: true } });
        const totalRoomInventory = totalRooms._sum.totalCount || 0;
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfToday = new Date(startOfToday.getTime() + 86400000);
        const next30 = new Date(now.getTime() + 30 * 86400000);
        const bookedRoomNights30d = allBookings
          .filter((b) => new Date(b.checkOut) > now && new Date(b.checkIn) < next30)
          .reduce((sum, b) => {
            const start = new Date(Math.max(new Date(b.checkIn).getTime(), now.getTime()));
            const end = new Date(Math.min(new Date(b.checkOut).getTime(), next30.getTime()));
            return sum + Math.max(0, Math.round((end.getTime() - start.getTime()) / 86400000));
          }, 0);
        const occupancyPct = totalRoomInventory > 0 ? Math.round((bookedRoomNights30d / (totalRoomInventory * 30)) * 100) : 0;
        const adr = bookedRoomNights > 0 ? Math.round(totalRevenue / bookedRoomNights) : 0;
        const revpar = totalRoomInventory > 0 ? Math.round(totalRevenue / (totalRoomInventory * 30)) : 0;
        const arrivalsToday = await db.booking.count({ where: { checkIn: { gte: startOfToday, lt: endOfToday }, status: { not: "CANCELLED" } } });
        const departuresToday = await db.booking.count({ where: { checkOut: { gte: startOfToday, lt: endOfToday }, status: { not: "CANCELLED" } } });
        const revenueTrend: any[] = [];
        for (let i = 6; i >= 0; i--) {
          const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
          const dayEnd = new Date(dayStart.getTime() + 86400000);
          const dayBookings = allBookings.filter((b) => b.createdAt >= dayStart && b.createdAt < dayEnd);
          revenueTrend.push({
            date: dayStart.toISOString().slice(0, 10),
            label: dayStart.toLocaleDateString("en-IN", { weekday: "short" }),
            revenue: dayBookings.reduce((s, b) => s + b.totalAmount, 0),
            bookings: dayBookings.length,
          });
        }
        const rooms = await db.room.findMany();
        const roomTypeStats = rooms.map((r) => {
          const roomBookings = allBookings.filter((b) => b.roomId === r.id);
          return {
            roomId: r.id, roomName: r.name, bookings: roomBookings.length,
            revenue: roomBookings.reduce((s, b) => s + b.totalAmount, 0),
            nights: roomBookings.reduce((s, b) => s + b.nights, 0),
            occupancy: totalRoomInventory > 0 ? Math.round((roomBookings.reduce((s, b) => s + b.nights, 0) / (r.totalCount * 30)) * 100) : 0,
          };
        });
        return NextResponse.json({ totalBookings, cancelledBookings, totalRevenue, occupancyPct, adr, revpar, arrivalsToday, departuresToday, totalRooms: totalRoomInventory, revenueTrend, roomTypeStats });
      }

      case "analytics": {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const last30Start = new Date(startOfToday.getTime() - 30 * 86400000);
        const allViews = await db.pageView.findMany({
          where: { createdAt: { gte: last30Start }, isBot: false },
          select: { path: true, referrer: true, sessionId: true, createdAt: true },
        });
        const todayViews = allViews.filter((v) => v.createdAt >= startOfToday);
        const todaySessions = new Set(todayViews.map((v) => v.sessionId).filter(Boolean)).size;
        const last7Days: any[] = [];
        for (let i = 6; i >= 0; i--) {
          const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
          const dayEnd = new Date(dayStart.getTime() + 86400000);
          const dayViews = allViews.filter((v) => v.createdAt >= dayStart && v.createdAt < dayEnd);
          const uniqueCount = new Set(dayViews.map((v) => v.sessionId).filter(Boolean)).size;
          last7Days.push({ date: dayStart.toISOString().slice(0, 10), label: dayStart.toLocaleDateString("en-IN", { weekday: "short" }), pageViews: dayViews.length, uniqueVisitors: uniqueCount, sessions: uniqueCount });
        }
        const pageCounts: Record<string, number> = {};
        const referrerCounts: Record<string, number> = {};
        for (const v of allViews) {
          pageCounts[v.path] = (pageCounts[v.path] || 0) + 1;
          if (v.referrer) { try { const host = new URL(v.referrer).hostname.replace(/^www\./, ""); if (host && !host.includes("rkresidency") && !host.includes("localhost") && !host.includes("space-z")) referrerCounts[host] = (referrerCounts[host] || 0) + 1; } catch {} }
        }
        const topPages = Object.entries(pageCounts).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([path, views]) => ({ path, views }));
        const topReferrers = Object.entries(referrerCounts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([source, visits]) => ({ source, visits }));
        const monthlyTrend: any[] = [];
        for (let i = 5; i >= 0; i--) {
          const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
          let views: number, uniqueCount: number;
          if (monthStart >= last30Start) {
            const monthViews = allViews.filter((v) => v.createdAt >= monthStart && v.createdAt < monthEnd);
            views = monthViews.length; uniqueCount = new Set(monthViews.map((v) => v.sessionId).filter(Boolean)).size;
          } else {
            views = await db.pageView.count({ where: { createdAt: { gte: monthStart, lt: monthEnd }, isBot: false } });
            uniqueCount = views;
          }
          const bookings = await db.booking.count({ where: { createdAt: { gte: monthStart, lt: monthEnd }, status: { not: "CANCELLED" } } });
          const revenueAgg = await db.booking.aggregate({ where: { createdAt: { gte: monthStart, lt: monthEnd }, status: { not: "CANCELLED" } }, _sum: { totalAmount: true } });
          monthlyTrend.push({ month: monthStart.toISOString().slice(0, 7), label: monthStart.toLocaleDateString("en-IN", { month: "short" }), pageViews: views, uniqueVisitors: uniqueCount, bookings, revenue: revenueAgg._sum.totalAmount || 0 });
        }
        const totalBookings = await db.booking.count({ where: { createdAt: { gte: last30Start }, status: { not: "CANCELLED" } } });
        const conversionRate = allViews.length > 0 ? parseFloat(((totalBookings / allViews.length) * 100).toFixed(2)) : 0;
        const seoKeywords = await db.sEOKeyword.findMany({ orderBy: [{ clicks: "desc" }], take: 15 });
        return NextResponse.json({
          today: { pageViews: todayViews.length, uniqueVisitors: todaySessions, sessions: todaySessions },
          last7Days, topPages, topReferrers, monthlyTrend,
          bookingFunnel: { views: allViews.length, checks: Math.max(totalBookings * 8, Math.round(allViews.length * 0.05)), bookings: totalBookings, conversionRate },
          seoKeywords,
        });
      }

      case "bookings": {
        // Automatic payment lifecycle sweep — cancels abandoned gateway sessions
        // and pulls Razorpay truth for pending orders. Cheap no-op when nothing
        // is pending; wrapped so the admin panel never breaks on sweep errors.
        try {
          const { sweepBookings } = await import("@/lib/booking-sync");
          const sweep = await sweepBookings();
          if (sweep.cancelled || sweep.reconciledPaid) {
            console.log(`[/api/admin/all] sweep: cancelled=${sweep.cancelled} reconciled=${sweep.reconciledPaid}`);
          }
        } catch (sweepErr) {
          console.error("[/api/admin/all] booking sweep failed:", sweepErr);
        }
        const limit = Math.min(parseInt(url.searchParams.get("limit") || "20", 10) || 20, 100);
        const offset = Math.max(parseInt(url.searchParams.get("offset") || "0", 10) || 0, 0);
        const where: any = {};
        if (status !== "ALL") where.status = status;
        if (search) { where.OR = [{ referenceCode: { contains: search } }, { guestName: { contains: search } }, { guestEmail: { contains: search } }, { guestPhone: { contains: search } }]; }
        const [bookings, total] = await Promise.all([
          db.booking.findMany({ where, include: { room: { select: { name: true, slug: true } } }, orderBy: [{ createdAt: "desc" }], take: limit, skip: offset }),
          db.booking.count({ where }),
        ]);
        return NextResponse.json({ bookings, total });
      }

      case "booking_detail": {
        // Returns full booking detail for admin BookingDetailModal.
        // Includes: booking + room (full) + guest + all financial fields.
        const id = url.searchParams.get("id") || "";
        if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
        const booking = await db.booking.findUnique({
          where: { id },
          include: {
            room: { select: { id: true, name: true, slug: true, view: true, bedType: true, maxGuests: true, sizeSqft: true, basePrice: true, imageUrls: true } },
            guest: true,
          },
        });
        if (!booking) return NextResponse.json({ error: "Not found" }, { status: 404 });
        // Pull relevant site settings (brand, contact, gstin) for PDF rendering.
        const settings = await db.siteSetting.findMany({
          where: { key: { in: ["brand_name", "brand_tagline", "phone_primary", "phone_primary_tel", "email_primary", "address_full", "gstin", "website_url"] } },
          select: { key: true, value: true },
        });
        const cfg: Record<string, string> = {};
        settings.forEach((s) => { cfg[s.key] = s.value; });
        return NextResponse.json({ booking, settings: cfg });
      }

       case "inventory": {
        const dateStr = url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
        const viewDate = new Date(dateStr + "T00:00:00");
        const nextDay = new Date(viewDate.getTime() + 86400000);
        const allRooms = await db.room.findMany({ orderBy: [{ sortOrder: "asc" }] });
        const activeBookings = await db.booking.findMany({
          where: { status: { not: "CANCELLED" }, checkIn: { lt: nextDay }, checkOut: { gt: viewDate } },
          select: { id: true, referenceCode: true, guestName: true, checkIn: true, checkOut: true, nights: true, status: true, totalAmount: true, roomId: true },
        });
        // Per-day inventory control rows (open/close/override) for the viewed day
        const dayControls = await db.roomInventoryDay.findMany({
          where: { date: new Date(`${dateStr}T00:00:00.000Z`) },
          select: { roomId: true, isClosed: true, sellableOverride: true },
        });
        const controlByRoom = new Map(dayControls.map((c) => [c.roomId, c]));
        const rooms = allRooms.map((room) => {
          const roomBookings = activeBookings.filter((b) => b.roomId === room.id);
          const control = controlByRoom.get(room.id);
          // Effective sellable honours admin open/close for this day
          const sellable = control?.isClosed ? 0 : (control?.sellableOverride ?? room.totalCount);
          return {
            id: room.id, name: room.name, slug: room.slug, basePrice: room.basePrice, totalCount: room.totalCount, maxGuests: room.maxGuests, badge: room.badge,
            bookedCount: roomBookings.length,
            availableCount: Math.max(0, sellable - roomBookings.length),
            closed: control?.isClosed ?? false,
            sellableOverride: control?.sellableOverride ?? null,
            activeBookings: roomBookings,
          };
        });
        return NextResponse.json({ rooms, date: dateStr });
      }
        
      case "rooms": {
        const rooms = await db.room.findMany({ orderBy: [{ sortOrder: "asc" }] });
        return NextResponse.json({ rooms });
      }

      case "offers": {
        const offers = await db.offer.findMany({ orderBy: [{ featured: "desc" }, { validFrom: "asc" }] });
        return NextResponse.json({ offers });
      }

      case "blog": {
        const posts = await db.blogPost.findMany({ orderBy: [{ publishedAt: "desc" }] });
        return NextResponse.json({ posts });
      }

      case "calendar": {
        const rows = await db.contentCalendar.findMany({
          orderBy: [{ month: "asc" }, { event: "asc" }],
          include: { linkedPost: { select: { id: true, slug: true, title: true, status: true } } },
        });
        return NextResponse.json({
          rows: rows.map((r) => ({ ...r, post: r.linkedPost })),
        });
      }

      case "reviews": {
        // One-time demo→real reviews swap (no-op after first success).
        await ensureRealReviews();
        const reviews = await db.review.findMany({ orderBy: [{ createdAt: "desc" }] });
        return NextResponse.json({ reviews });
      }

      case "content": {
        const items = await db.siteContent.findMany({ orderBy: [{ section: "asc" }, { key: "asc" }] });
        return NextResponse.json({ items });
      }

      case "seo_keywords": {
        // Effective primary keywords + where they came from, so the admin
        // editor always shows exactly what the live site renders. Also returns
        // every per-page set in one shot so the tab's page selector can switch
        // targets without extra round-trips.
        const { keywords, source, pageSets, globalKeywords } = await getSeoKeywords();
        return NextResponse.json({ keywords, source, pageSets, globalKeywords });
      }

      case "settings": {
        const settings = await db.siteSetting.findMany({ orderBy: [{ category: "asc" }, { key: "asc" }] });
        return NextResponse.json({ settings });
      }

      case "theme": {
        const themes = await db.themeSetting.findMany({ orderBy: [{ key: "asc" }] });
        return NextResponse.json({ themes });
      }

      case "users": {
        if (admin.role !== "SUPER_ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        const users = await db.adminUser.findMany({ select: { id: true, email: true, name: true, role: true, createdAt: true }, orderBy: [{ createdAt: "asc" }] });
        return NextResponse.json({ users });
      }

      case "data": {
        const [subscribers, messages, auditLogs] = await Promise.all([
          db.newsletterSubscriber.findMany({ orderBy: [{ createdAt: "desc" }] }),
          db.contactMessage.findMany({ orderBy: [{ createdAt: "desc" }] }),
          db.auditLog.findMany({ orderBy: [{ createdAt: "desc" }], take: 100, include: { admin: { select: { name: true, email: true } } } }),
        ]);
        return NextResponse.json({ subscribers, messages, auditLogs });
      }

      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (e) {
    console.error("[/api/admin/all GET]", action, e);
    return NextResponse.json({ error: `Failed: ${errReason(e)}` }, { status: 500 });
  }
}

/**
 * PATCH /api/admin/all
 * Body: { action: "XXX", ...payload }
 * Consolidated admin PATCH endpoint.
 *
 * Actions: booking_status, content, seo_keywords, seo_keywords_page, setting, theme, review, room, offer, blog_post
 */
export async function PATCH(req: Request) {
  const admin = await verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { action } = body as { action: string };

    switch (action) {
      case "booking_status": {
        const { id, bookingAction } = body as { id: string; bookingAction: string };
        const booking = await db.booking.findUnique({ where: { id } });
        if (!booking) return NextResponse.json({ error: "Not found" }, { status: 404 });
        const updates: Record<string, string | number> = {};
        let logAction = "";
        switch (bookingAction) {
          case "CHECK_IN": updates.status = "CHECKED_IN"; logAction = "BOOKING_CHECKED_IN"; break;
          case "CHECK_OUT": updates.status = "CHECKED_OUT"; logAction = "BOOKING_CHECKED_OUT"; break;
          case "CANCEL": updates.status = "CANCELLED"; logAction = "BOOKING_CANCELLED"; break;
          case "MARK_PAID":
            updates.paymentStatus = "PAID"; updates.paidAmount = booking.totalAmount; logAction = "BOOKING_MARKED_PAID"; break;
          case "REFUND": updates.paymentStatus = "REFUNDED"; logAction = "BOOKING_REFUNDED"; break;
          // OTA-style payment mode dropdown — the ONLY three settlement modes.
          // Picking a mode records how the booking is settled (money + status together).
          case "SET_MODE_PREPAID":
            updates.paymentMethod = "PREPAID";
            updates.paymentStatus = "PAID";
            updates.paidAmount = booking.totalAmount;
            logAction = "BOOKING_MODE_SET"; break;
          case "SET_MODE_PARTIAL_PAID":
            updates.paymentMethod = "PARTIAL_PAID";
            updates.paymentStatus = "PARTIAL";
            updates.paidAmount = payableNow("PARTIAL_PAID", booking.totalAmount);
            logAction = "BOOKING_MODE_SET"; break;
          case "SET_MODE_PAY_AT_HOTEL":
            updates.paymentMethod = "PAY_AT_HOTEL";
            updates.paymentStatus = "PENDING";
            updates.paidAmount = 0;
            logAction = "BOOKING_MODE_SET"; break;
          default: return NextResponse.json({ error: "Invalid action" }, { status: 400 });
        }
        const updated = await db.booking.update({ where: { id }, data: updates });
        await db.auditLog.create({ data: { adminId: admin.id, action: logAction, entity: "Booking", entityId: booking.id, details: `${bookingAction} for ${booking.referenceCode}` } });
        return NextResponse.json({ ok: true, booking: updated });
      }

      case "content": {
        const { id, value } = body as { id: string; value: string };
        const item = await db.siteContent.update({ where: { id }, data: { value } });
        await db.auditLog.create({ data: { adminId: admin.id, action: "CONTENT_UPDATED", entity: "SiteContent", entityId: item.id, details: `Updated "${item.key}"` } });
        return NextResponse.json({ ok: true, item });
      }

      case "seo_keywords": {
        // Owner-saved primary keyword list. Parsed/capped/deduped by the same
        // helper the site renders with, so what is saved is what goes live.
        const raw = (body as { keywords?: unknown }).keywords;
        if (!Array.isArray(raw) || raw.some((k) => typeof k !== "string")) {
          return NextResponse.json({ error: "Invalid keywords" }, { status: 400 });
        }
        const value = parseKeywords(raw.join(","))
          .slice(0, SEO_KEYWORDS_MAX_COUNT)
          .join(", ");
        const item = await db.siteContent.upsert({
          where: { key: SEO_KEYWORDS_CONTENT_KEY },
          update: { value },
          create: {
            key: SEO_KEYWORDS_CONTENT_KEY,
            value,
            section: SEO_KEYWORDS_SECTION,
            type: SEO_KEYWORDS_TYPE,
            label: SEO_KEYWORDS_LABEL,
          },
        });
        await db.auditLog.create({
          data: { adminId: admin.id, action: "SEO_KEYWORDS_UPDATED", entity: "SiteContent", entityId: item.id, details: `Primary SEO keywords updated (${parseKeywords(value).length} keywords)` },
        });
        return NextResponse.json({ ok: true, keywords: parseKeywords(value), source: "custom" });
      }

      case "seo_keywords_page": {
        // OWNER FEATURE (Nov 2026): per-page keyword sets. body = { pageKey,
        // keywords[] }. An empty keywords array CLEARS the page's own set so
        // the page falls back to the global list — nothing else is touched.
        // Same parse/dedupe/cap helper the site renders with: saved = live.
        const { pageKey, keywords: rawKeywords } = body as { pageKey?: string; keywords?: unknown };
        if (!pageKey || !SEO_PAGES.some((p) => p.key === pageKey)) {
          return NextResponse.json({ error: "Invalid pageKey" }, { status: 400 });
        }
        if (!Array.isArray(rawKeywords) || rawKeywords.some((k) => typeof k !== "string")) {
          return NextResponse.json({ error: "Invalid keywords" }, { status: 400 });
        }
        const parsed = parseKeywords(rawKeywords.join(",")).slice(0, SEO_KEYWORDS_MAX_COUNT);

        const existing = await db.siteContent.findUnique({
          where: { key: SEO_KEYWORDS_PAGES_CONTENT_KEY },
          select: { id: true, value: true },
        });
        const currentSets = parsePageSets(existing?.value);
        if (parsed.length === 0) delete currentSets[pageKey];
        else currentSets[pageKey] = parsed;
        const value = serializePageSets(currentSets);

        const item = await db.siteContent.upsert({
          where: { key: SEO_KEYWORDS_PAGES_CONTENT_KEY },
          update: { value },
          create: {
            key: SEO_KEYWORDS_PAGES_CONTENT_KEY,
            value,
            section: SEO_KEYWORDS_SECTION,
            type: SEO_KEYWORDS_TYPE,
            label: "Per-page SEO keywords",
          },
        });
        await db.auditLog.create({
          data: {
            adminId: admin.id,
            action: "SEO_KEYWORDS_PAGE_UPDATED",
            entity: "SiteContent",
            entityId: item.id,
            details: parsed.length === 0
              ? `Per-page keywords cleared for "${pageKey}" (falls back to global list)`
              : `Per-page keywords updated for "${pageKey}" (${parsed.length} keywords)`,
          },
        });
        return NextResponse.json({ ok: true, pageKey, keywords: parsed, pageSets: currentSets });
      }

      case "setting": {
        const { id, value } = body as { id: string; value: string };
        const setting = await db.siteSetting.update({ where: { id }, data: { value } });
        await db.auditLog.create({ data: { adminId: admin.id, action: "SETTING_UPDATED", entity: "SiteSetting", entityId: setting.id, details: `Updated "${setting.key}"` } });
        return NextResponse.json({ ok: true, setting });
      }

      case "theme": {
        const { id, value } = body as { id: string; value: string };
        const theme = await db.themeSetting.update({ where: { id }, data: { value } });
        await db.auditLog.create({ data: { adminId: admin.id, action: "THEME_UPDATED", entity: "ThemeSetting", entityId: theme.id, details: `Updated ${theme.key} = ${value}` } });
        return NextResponse.json({ ok: true, theme });
      }

      case "review": {
        const { id, reviewAction } = body as { id: string; reviewAction: "APPROVE" | "HIDE" };
        const review = await db.review.update({ where: { id }, data: { approved: reviewAction === "APPROVE" } });
        await db.auditLog.create({ data: { adminId: admin.id, action: reviewAction === "APPROVE" ? "REVIEW_APPROVED" : "REVIEW_HIDDEN", entity: "Review", entityId: review.id, details: `Review "${review.title}"` } });
        return NextResponse.json({ ok: true, review });
      }

      case "review_create": {
        // Owner adds a review manually (Admin → Reviews → Add Review).
        // Owner-entered reviews go live immediately and are verified by
        // definition — the owner is the source of truth for his own hotel.
        const { guestName, guestLocation, rating, title, body: reviewBody, source, avatarUrl, verified } = body as {
          guestName?: string; guestLocation?: string; rating?: number; title?: string;
          body?: string; source?: string; avatarUrl?: string; verified?: boolean;
        };
        if (!guestName || !title || !reviewBody || !rating || rating < 1 || rating > 5) {
          return NextResponse.json({ error: "Name, rating (1-5), title and review text are required" }, { status: 400 });
        }
        const created = await db.review.create({
          data: {
            guestName: guestName.trim(),
            guestLocation: guestLocation?.trim() || null,
            rating: Math.round(rating),
            title: title.trim(),
            body: reviewBody.trim(),
            source: source || "GOOGLE",
            verified: verified !== false,
            approved: true,
            avatarUrl: avatarUrl?.trim() || null,
          },
        });
        await db.auditLog.create({ data: { adminId: admin.id, action: "REVIEW_CREATED", entity: "Review", entityId: created.id, details: `Added review "${created.title}" by ${created.guestName}` } });
        return NextResponse.json({ ok: true, review: created });
      }

      case "review_update": {
        const { id, ...patch } = body as Record<string, any> & { id: string };
        if (!id) return NextResponse.json({ error: "Review id required" }, { status: 400 });
        const data: Record<string, any> = {};
        if (typeof patch.guestName === "string" && patch.guestName.trim()) data.guestName = patch.guestName.trim();
        if (typeof patch.guestLocation === "string") data.guestLocation = patch.guestLocation.trim() || null;
        if (typeof patch.rating === "number" && patch.rating >= 1 && patch.rating <= 5) data.rating = Math.round(patch.rating);
        if (typeof patch.title === "string" && patch.title.trim()) data.title = patch.title.trim();
        if (typeof patch.body === "string" && patch.body.trim()) data.body = patch.body.trim();
        if (typeof patch.source === "string" && patch.source) data.source = patch.source;
        if (typeof patch.avatarUrl === "string") data.avatarUrl = patch.avatarUrl.trim() || null;
        if (typeof patch.verified === "boolean") data.verified = patch.verified;
        if (typeof patch.approved === "boolean") data.approved = patch.approved;
        const updated = await db.review.update({ where: { id }, data });
        await db.auditLog.create({ data: { adminId: admin.id, action: "REVIEW_UPDATED", entity: "Review", entityId: updated.id, details: `Edited review "${updated.title}"` } });
        return NextResponse.json({ ok: true, review: updated });
      }

      case "review_delete": {
        const { id } = body as { id?: string };
        if (!id) return NextResponse.json({ error: "Review id required" }, { status: 400 });
        const existing = await db.review.findUnique({ where: { id } });
        if (!existing) return NextResponse.json({ error: "Review not found" }, { status: 404 });
        await db.review.delete({ where: { id } });
        await db.auditLog.create({ data: { adminId: admin.id, action: "REVIEW_DELETED", entity: "Review", entityId: id, details: `Deleted review "${existing.title}" by ${existing.guestName}` } });
        return NextResponse.json({ ok: true });
      }

      case "setting_create": {
        const { key, value, label, category } = body as { key: string; value: string; label?: string; category?: string };
        const setting = await db.siteSetting.upsert({
          where: { key },
          create: { key, value, label: label || key, category: category || "general" },
          update: { value, label: label || key, category: category || "general" },
        });
        await db.auditLog.create({ data: { adminId: admin.id, action: "SETTING_CREATED", entity: "SiteSetting", entityId: setting.id, details: `Created setting ${key}` } });
        return NextResponse.json({ ok: true, setting });
      }

      case "whatsapp_test": {
        // Fire a real test message to the owner via the shared CallMeBot
        // gateway so the admin can verify number + API key without creating
        // a booking. sent=false means config is missing/incorrect.
        const { notifyOwnerWhatsApp } = await import("@/lib/booking-sync");
        const sent = await notifyOwnerWhatsApp(
          "*TEST MESSAGE — RK Residency*\nWhatsApp alerts bilkul sahi kaam kar rahe hain. Ab aapko har website booking ki full detail (guest, room, dates, amount) yahin aayegi."
        );
        await db.auditLog.create({ data: { adminId: admin.id, action: "WHATSAPP_TEST", entity: "SiteSetting", entityId: "whatsapp-test", details: sent ? "Owner WhatsApp test delivered" : "Owner WhatsApp test failed — check whatsapp_enabled/owner_phone/api_key" } });
        return NextResponse.json({ ok: true, sent });
      }

      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (e) {
    console.error("[/api/admin/all PATCH]", e);
    return NextResponse.json({ error: `Failed: ${errReason(e)}` }, { status: 500 });
  }
}
