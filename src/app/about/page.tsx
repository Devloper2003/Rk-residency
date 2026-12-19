import { AboutPage } from "@/components/rk/pages/AboutPage";
import { db } from "@/lib/db";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";


// Live DB inventory on every request (same as the homepage).
export const dynamic = "force-dynamic";

// ≤60 chars per the SEO spec (the longer wording, 63 chars, truncated in Google)
const pageTitle = "About RK Residency | Family-Friendly Hotel in Vrindavan";
const pageDescription = "RK Residency honours the legacy of Late Shri Ravi Karan Singh, a Kargil War hero — a peaceful, family-friendly stay for every devotee in Vrindavan.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "about",
    path: "/about",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/heritage-room.webp",
  });
}

export default async function AboutRoute() {
  // Audit H2: the rooms stat is the REAL inventory from the database, never a
  // hardcoded number.
  const rooms = await db.room.findMany({ select: { totalCount: true } });
  const roomsTotal = rooms.reduce((s, r) => s + r.totalCount, 0);
  return <AboutPage roomsTotal={roomsTotal} />;
}
