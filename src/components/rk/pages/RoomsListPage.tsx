"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Users, Maximize, BedDouble, Sparkles, ArrowRight } from "lucide-react";
import { PageShell } from "../PageShell";
import { Reveal, Lotus } from "../Motifs";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/lib/router";
import { useContentValue } from "@/lib/site-content";
import { BUSINESS } from "@/lib/site.config";
import { realDistanceCopy } from "@/lib/copy-normalize";
import { roomImageAlt, sanitizeRoomView } from "@/lib/room-display";

const BREADCRUMBS = [
  { name: "Home", path: "/" },
  { name: "Rooms & Suites", path: "/rooms" },
];

type Room = {
  id: string; slug: string; name: string; tagline: string; description: string;
  basePrice: number; maxGuests: number; sizeSqft: number; bedType: string;
  view: string; imageUrls: string; amenities: string; totalCount: number;
  badge: string | null; featured: boolean;
};

const FILTERS = [{ id: "all", label: "All" }];

/**
 * Filter tabs are derived from the REAL room list (SSR data) — one tab per
 * room plus "All" — so the page can never show a tab that matches nothing
 * (the old hard-coded Family/Villa tabs predate the real room list and
 * rendered empty; the /rooms meta no longer mentions a "Gokul Royal Villa"
 * that does not exist). Adding a room in Admin → Rooms adds its tab
 * automatically.
 */
function buildFilters(rooms: Room[]) {
  const seen = new Set<string>();
  const tabs = rooms
    .filter((r) => {
      if (seen.has(r.slug)) return false;
      seen.add(r.slug);
      return true;
    })
    .map((r) => ({ id: r.slug, label: r.name }));
  return [...FILTERS, ...tabs];
}

function matchFilter(room: Room, filter: string) {
  if (filter === "all") return true;
  return room.slug === filter;
}

export function RoomsListPage({ initialRooms }: { initialRooms?: Room[] }) {
  const navigate = useRouter((s) => s.navigate);
  // Opens the global booking modal (root layout) with THIS room preselected.
  const openBooking = useRouter((s) => s.openBooking);
  // SSR: when the server page passes initialRooms, the room cards are part of
  // the initial HTML (crawlable). The client fetch remains only as a fallback.
  const [rooms, setRooms] = useState<Room[]>(initialRooms || []);
  const [loading, setLoading] = useState(!initialRooms);
  const [filter, setFilter] = useState("all");
  // Admin-editable header background (Content tab → Rooms Page Header).
  // Previously hardcoded, so admin changes to rooms_page.background_image
  // would never have shown.
  const headerBg = useContentValue("rooms_page.background_image", "/images/heritage-room.webp");

  useEffect(() => {
    if (initialRooms) return; // data already rendered server-side
    fetch("/api/rooms")
      .then((r) => r.json())
      .then((data) => {
        setRooms(data.rooms || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [initialRooms]);

  const filters = buildFilters(rooms);
  const visible = rooms.filter((r) => matchFilter(r, filter));

  // "Starting from ₹X per night" — real price from the SSR room data unless
  // the owner pins one in site.config. Rendered in the initial HTML.
  const startingFrom =
    BUSINESS.startingFromPrice ||
    (rooms.length ? Math.min(...rooms.map((r) => r.basePrice)) : 0);

  return (
    <PageShell
      title="Rooms & Suites in Vrindavan"
      subtitle="Every room at RK Residency is thoughtfully curated to provide comfort, elegance, and a peaceful escape in the sacred city of Vrindavan. Explore each room category to view detailed amenities, photo galleries, and seamless booking options."
      accent="teal"
      breadcrumbs={BREADCRUMBS}
      backgroundImage={headerBg}
    >
      {/* Starting price — visible in the initial HTML (SEO + conversion) */}
      {startingFrom > 0 && (
        <p className="mb-8 text-center font-display text-base text-charcoal sm:text-lg">
          Starting from{" "}
          <span className="font-serif text-2xl font-bold text-teal">
            ₹{startingFrom.toLocaleString("en-IN")}
          </span>{" "}
          <span className="text-charcoal-soft">per night</span>
        </p>
      )}

      {/* Filters — derived from the real room list */}
      <div className="mb-10 flex flex-wrap justify-center gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-all focus-ring ${
              filter === f.id
                ? "border-teal bg-teal text-ivory shadow-sm"
                : "border-charcoal/15 bg-white text-charcoal-soft hover:border-teal/40 hover:text-teal"
            }`}
            aria-pressed={filter === f.id}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[440px] animate-pulse rounded-3xl bg-charcoal/5" />
          ))}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((r, i) => {
            const imgs: string[] = JSON.parse(r.imageUrls || "[]");
            const amenities: string[] = JSON.parse(r.amenities || "[]");
            const tagline = realDistanceCopy(r.tagline);
            return (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: i * 0.06 }}
                className="group block w-full overflow-hidden rounded-3xl border border-charcoal/10 bg-white text-left shadow-sm transition-all hover:shadow-xl focus-ring"
              >
                <button
                  onClick={() => navigate("room-detail", r.slug)}
                  className="relative block h-64 w-full overflow-hidden focus-ring"
                  aria-label={`View ${r.name} details`}
                >
                  <img
                    src={imgs[0] || "/images/heritage-room.webp"}
                    alt={roomImageAlt(r.name, r.view)}
                    width={800}
                    height={600}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-charcoal/85 via-charcoal/20 to-transparent" />
                  {r.badge && (
                    <div className="absolute left-4 top-4 rounded-full border border-gold/40 bg-teal/85 px-3 py-1 text-xs font-semibold text-ivory backdrop-blur-sm">
                      <Sparkles className="mr-1 inline h-3 w-3 text-gold-soft" />
                      {r.badge}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-5 text-ivory">
                    {sanitizeRoomView(r.view) && (
                      <div className="font-display text-xs uppercase tracking-[0.28em] text-gold-soft">
                        {sanitizeRoomView(r.view)}
                      </div>
                    )}
                    <h2 className="mt-1 font-serif text-2xl font-semibold">{r.name}</h2>
                    <p className="font-display text-sm text-ivory/80">{tagline}</p>
                  </div>
                </button>
                <div className="p-5">
                  <div className="mb-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-ivory px-2 py-2">
                      <Users className="mx-auto h-4 w-4 text-teal" />
                      <div className="mt-1 text-xs font-semibold text-charcoal">{r.maxGuests}</div>
                    </div>
                    <div className="rounded-lg bg-ivory px-2 py-2">
                      <Maximize className="mx-auto h-4 w-4 text-teal" />
                      <div className="mt-1 text-xs font-semibold text-charcoal">{r.sizeSqft}</div>
                    </div>
                    <div className="rounded-lg bg-ivory px-2 py-2">
                      <BedDouble className="mx-auto h-4 w-4 text-teal" />
                      <div className="mt-1 text-xs font-semibold text-charcoal">{r.bedType}</div>
                    </div>
                  </div>
                  <p className="mb-3 line-clamp-2 text-sm text-charcoal-soft">{r.description}</p>
                  <div className="mb-4 flex flex-wrap gap-1.5">
                    {amenities.slice(0, 2).map((a) => (
                      <span key={a} className="rounded-full bg-marsala/5 px-2.5 py-1 text-[11px] font-medium text-marsala">
                        {a}
                      </span>
                    ))}
                    {amenities.length > 2 && (
                      <span className="rounded-full bg-charcoal/5 px-2.5 py-1 text-[11px] font-medium text-charcoal-soft">
                        +{amenities.length - 2} more
                      </span>
                    )}
                  </div>
                  <div className="border-t border-charcoal/10 pt-4">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-charcoal-soft">From</div>
                        <div className="font-serif text-2xl font-bold text-teal">
                          ₹{r.basePrice.toLocaleString("en-IN")}
                          <span className="ml-1 font-sans text-xs font-normal text-charcoal-soft">/ night</span>
                        </div>
                      </div>
                      <button
                        onClick={() => navigate("room-detail", r.slug)}
                        className="inline-flex items-center gap-1 font-display text-sm font-semibold text-teal transition-colors hover:text-teal-deep focus-ring"
                        aria-label={`View ${r.name} details`}
                      >
                        View details
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                    {/* Owner ask: a Book Now button on EVERY room card. Opens
                        the global booking modal with this room preselected —
                        the same DB price list as the homepage and /offers. */}
                    <Button
                      onClick={() => openBooking(r.slug)}
                      className="cta-glow mt-3 w-full rounded-full bg-teal py-2.5 text-sm font-semibold text-ivory transition-all hover:bg-teal-deep"
                      aria-label={`Book ${r.name} now`}
                    >
                      Book Now
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <div className="mt-12 flex items-center justify-center">
        <Lotus size={18} className="text-gold" />
        <span className="mx-3 font-display text-xs text-charcoal-soft">
          {BUSINESS.breakfastIncluded
            ? "Daily satvik breakfast included in all rates."
            : "All rates exclude daily satvik breakfast."}
        </span>
        <Lotus size={18} className="text-gold" />
      </div>
    </PageShell>
  );
}
