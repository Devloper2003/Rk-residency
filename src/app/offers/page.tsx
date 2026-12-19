import { OffersListPage } from "@/components/rk/pages/OffersPages";
import { db } from "@/lib/db";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";

export const dynamic = "force-dynamic";

const pageTitle = "Offers & Packages — RK Residency Vrindavan";
const pageDescription = "Janmashtami Devotional Package, Holi Braj Experience, Stay 3 Pay 2 Pilgrim Saver. Sacred seasons, thoughtfully packaged at RK Residency.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "offers",
    path: "/offers",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/hero-vrindavan.webp",
  });
}

export default async function OffersRoute() {
  // SSR the SAME room rows the homepage and /rooms render — the owner's rule
  // is ONE price list across homepage, Rooms page and Offers page, so the
  // rates block on /offers reads the live DB prices at request time.
  const rooms = await db.room.findMany({ orderBy: [{ sortOrder: "asc" }] });
  return <OffersListPage initialRooms={rooms} />;
}
