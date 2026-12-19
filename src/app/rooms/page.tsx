import { RoomsListPage } from "@/components/rk/pages/RoomsListPage";
import { db } from "@/lib/db";
import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo-manager";


export const dynamic = "force-dynamic";

// ≤60 chars per the SEO spec (the longer wording, 67 chars, truncated in Google)
const pageTitle = "Rooms & Suites at RK Residency Vrindavan";
const pageDescription =
  "Explore the Deluxe Room, Suite and Triple Bedroom at RK Residency Vrindavan — book direct, 1.6 km from ISKCON Vrindavan.";

export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "rooms",
    path: "/rooms",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "/images/heritage-room.webp",
  });
}

export default async function RoomsRoute() {
  // SSR: room data is fetched on the server so names, prices and descriptions
  // are present in the initial HTML (crawlable without JS).
  const rooms = await db.room.findMany({ orderBy: [{ sortOrder: "asc" }] });
  return <RoomsListPage initialRooms={rooms} />;
}
