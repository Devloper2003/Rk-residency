"use client";

import { useRef, useState, useEffect } from "react";
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion";
import { CalendarDays, ChevronDown, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Diya, Stars } from "./Motifs";
import { WeatherWidget } from "./WeatherWidget";
import { useContentValue, parseJsonArray } from "@/lib/site-content";
import { BUSINESS } from "@/lib/site.config";
import { realDistanceCopy, HERO_SUBHEADLINE } from "@/lib/copy-normalize";

export function Hero({ onBookClick }: { onBookClick: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });

  const bgImage = useContentValue("hero.background_image", "/uploads/rk-residency-vrindavan-hero.webp");
  // Owner rule (Dec 2026): the hero alt text must NOT carry a proximity claim
  // ("…hotel near Banke Bihari Mandir…" was still stored in the DB row). The
  // fallback and any stale DB value are healed to the honest area name by
  // realDistanceCopy() — the hotel is identified by Kailash Nagar instead.
  const bgImageAlt = realDistanceCopy(
    useContentValue("hero.background_alt", "RK Residency Vrindavan hotel in Kailash Nagar — golden-hour temple skyline")
  );
  // Owner rule (Dec 2026): the DB badge row still stores "On the banks of the
  // Yamuna" — realDistanceCopy() swaps it for the honest temple-anchored badge
  // at render time (source rows are fixed by scripts/sync-real-claims-content.ts).
  const locationBadge = realDistanceCopy(
    useContentValue("hero.location_badge", "Vrindavan · Near Prem Mandir & ISKCON")
  );
  // SEO: the single <h1> on the homepage carries the primary keyword and
  // MATCHES the page title. The DB rows still hold the poetic override —
  // realDistanceCopy() heals them to the keyword lines at render time.
  const headlineLine1 = realDistanceCopy(useContentValue("hero.headline_line1", "Hotel Near Prem Mandir & ISKCON,"));
  const headlineLine2 = realDistanceCopy(useContentValue("hero.headline_line2", "Vrindavan"));
  // The old tagline is now a subheading (h2) below the keyword h1.
  const tagline = useContentValue("hero.tagline", "Where the spirit of Braj finds its rest");
  // Owner rule (Dec 2026, updated): the hero line is the owner's VERBATIM
  // string — "A peaceful, family-friendly stay 1.6 km from ISKCON Vrindavan"
  // (figure from site.config BUSINESS.distances.iskcon). No "heritage-luxury"
  // positioning; the old DB-stored "A heritage-luxury residency …" variant is
  // rewritten WHOLESALE to this exact line by realDistanceCopy().
  const subheadline = realDistanceCopy(
    useContentValue("hero.subheadline", HERO_SUBHEADLINE)
  );
  const ctaPrimary = useContentValue("hero.cta_primary", "Check Availability");
  const ctaSecondary = useContentValue("hero.cta_secondary", "Explore Rooms");
  // Rating line — shows ONLY real, verifiable Google Business Profile figures
  // (site.config BUSINESS.rating, mirrored in the Admin → Content DB row).
  // Owner rule (Dec 2026): hero ka 4.9 bhi 4.8 se match ho — the old
  // fabricated "4.9 · 1,240+ verified stays" DB row is normalized at render
  // time to the REAL Google aggregate (4.8 · 974) so every rating on the site
  // shows the same true figures. Never invented, and not emitted in JSON-LD
  // from here (that comes from BUSINESS.rating via hotelJsonLd).
  const ratingText = realDistanceCopy(useContentValue("hero.rating_text", ""));
  // "Featured on Google" links to the owner's real Google listing from
  // site.config so the trust claim carries a verifiable source. TripAdvisor is
  // NOT claimed until the owner supplies a real TripAdvisor listing URL.
  const featuredOnText = useContentValue("hero.featured_on_text", "Featured on Google");

  // Slider
  const slidesRaw = useContentValue("hero.slides", "[]");
  const slides = parseJsonArray<{ image: string; headline_line1?: string; headline_line2?: string; subheadline?: string }>(slidesRaw, []);
  const allImages = slides.length > 0 ? slides.map((s) => s.image) : [bgImage];
  const [currentSlide, setCurrentSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || allImages.length <= 1) return;
    const t = setInterval(() => { setCurrentSlide((i) => (i + 1) % allImages.length); }, 5000);
    return () => clearInterval(t);
  }, [paused, allImages.length]);

  const currentSlideData = slides[currentSlide] || {};
  // Owner rule (v2/v3): slides rotate IMAGES only — the keyword H1 stays
  // stable and always matches the page title. Slide-level headline fields in
  // the DB slides JSON (which still carry the poetic override until the
  // owner's DB run) are deliberately IGNORED here; per-slide subheadlines
  // still rotate and go through realDistanceCopy().
  const currentHeadline1 = headlineLine1;
  const currentHeadline2 = headlineLine2;
  // Slide subheadlines can also carry the banned vague-distance wording from
  // the DB — normalize them the same way as the base subheadline.
  const currentSubheadline = realDistanceCopy(currentSlideData.subheadline || subheadline);

  const skyY = useTransform(scrollYProgress, [0, 1], ["0%", prefersReducedMotion ? "0%" : "30%"]);
  const midY = useTransform(scrollYProgress, [0, 1], ["0%", prefersReducedMotion ? "0%" : "18%"]);
  const foreY = useTransform(scrollYProgress, [0, 1], ["0%", prefersReducedMotion ? "0%" : "8%"]);
  const overlayOpacity = useTransform(scrollYProgress, [0, 1], [0.55, 0.85]);
  const contentY = useTransform(scrollYProgress, [0, 1], ["0%", prefersReducedMotion ? "0%" : "60%"]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  return (
    <section
      id="home"
      ref={ref}
      className="relative h-[100svh] min-h-[640px] w-full overflow-hidden bg-teal-deep"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Layer 1 — sky / background image slider.
          Real <img> tags (not CSS backgrounds) so the hero has alt text,
          intrinsic width/height, and the LCP image is eager + high priority. */}
      <motion.div style={{ y: skyY }} className="absolute inset-0 z-0">
        <div className="relative h-[120%] w-full" aria-hidden="true">
          {allImages.map((img, i) => (
            <img
              key={i}
              src={img}
              alt={i === currentSlide ? bgImageAlt : ""}
              width={1600}
              height={900}
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : undefined}
              className="absolute inset-0 h-full w-full bg-cover bg-center object-cover transition-opacity duration-[1500ms] ease-in-out"
              style={{ opacity: i === currentSlide ? 1 : 0 }}
            />
          ))}
        </div>
      </motion.div>

      {/* Layer 2 — mid-ground temple silhouette & atmospheric overlay */}
      <motion.div style={{ y: midY }} className="absolute inset-0 z-10">
        <div className="absolute inset-0 bg-gradient-to-b from-teal-deep/30 via-teal-deep/20 to-charcoal/70" />
        <div className="absolute inset-0 bg-gradient-to-tr from-marsala/25 via-transparent to-gold/10" />
      </motion.div>

      {/* Layer 3 — foreground diya glow + Yamuna ripple */}
      <motion.div style={{ y: foreY }} className="absolute inset-x-0 bottom-0 z-20">
        <div className="bg-yamuna-ripple h-40 w-full opacity-60" />
        <div className="absolute -top-20 left-1/4 hidden md:block">
          <Diya size={48} className="text-gold opacity-90" />
        </div>
        <div className="absolute -top-12 right-1/4 hidden md:block">
          <Diya size={36} className="text-gold opacity-80" />
        </div>
      </motion.div>

      {/* Cinematic vignette + dark overlay */}
      <motion.div
        style={{ opacity: overlayOpacity }}
        className="absolute inset-0 z-30 bg-gradient-to-b from-charcoal/30 via-transparent to-charcoal/85"
      />

      {/* Content */}
      <motion.div
        style={{ y: contentY, opacity: contentOpacity }}
        className="absolute inset-0 z-40 flex flex-col items-center justify-center px-6 pt-20 text-center sm:pt-24"
      >
        {/* Tagline pill + weather */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="mb-6 flex flex-wrap items-center justify-center gap-3"
        >
          <div className="flex items-center gap-2 rounded-full border border-gold/40 bg-charcoal/30 px-4 py-1.5 backdrop-blur-sm">
            <MapPin className="h-3.5 w-3.5 text-gold" />
            <span className="font-display text-xs uppercase tracking-[0.3em] text-ivory/90">
              {locationBadge}
            </span>
          </div>
          <WeatherWidget />
        </motion.div>

        {/* Main headline — the page's single <h1>, carries the primary keyword */}
        <motion.h1
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.55, duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
          className="font-serif text-4xl font-semibold leading-[1.05] text-ivory sm:text-6xl lg:text-7xl xl:text-[5.5rem]"
        >
          {currentHeadline1}
          <br />
          <span className="text-gold-foil italic">{currentHeadline2}</span>
        </motion.h1>

        {/* Tagline — demoted to an <h2> subheading below the keyword h1 */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.65, duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          className="mt-5 font-serif text-lg italic text-ivory/90 sm:text-2xl"
        >
          {tagline}
        </motion.h2>

        {/* Sub-headline */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.75, duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          className="mt-6 max-w-2xl font-display text-base leading-relaxed text-ivory/85 sm:text-xl"
        >
          {currentSubheadline}
        </motion.p>

        {/* CTAs */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.95, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="mt-10 flex flex-col items-center gap-4 sm:flex-row"
        >
          <Button
            onClick={onBookClick}
            className="cta-glow group rounded-full bg-gradient-to-r from-gold via-gold-soft to-gold px-8 py-3.5 text-base font-semibold text-charcoal hover:from-gold-deep hover:to-gold"
          >
            <CalendarDays className="mr-2 h-5 w-5 transition-transform group-hover:scale-110" />
            {ctaPrimary}
          </Button>
          <a
            href="#rooms"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById("rooms")?.scrollIntoView({ behavior: "smooth" });
            }}
            className="rounded-full border border-ivory/40 bg-white/5 px-8 py-3.5 text-base font-semibold text-ivory backdrop-blur-sm transition-all hover:border-gold hover:bg-white/10 focus-ring"
          >
            {ctaSecondary}
          </a>
        </motion.div>

        {/* Rating proof */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2, duration: 0.8 }}
          className="mt-12 flex flex-col items-center gap-2 sm:flex-row sm:gap-6"
        >
          <div className="flex items-center gap-2">
            {ratingText && (
              <>
                <Stars rating={5} sizePx={16} className="text-gold" label="Rated 5 on Google" />
                <span className="text-sm font-medium text-ivory/90">
                  {ratingText}
                </span>
              </>
            )}
          </div>
          <div className="hidden h-4 w-px bg-ivory/30 sm:block" />
          {BUSINESS.maps.googleBusinessProfile ? (
            <a
              href={BUSINESS.maps.googleBusinessProfile}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs uppercase tracking-wider text-ivory/70 transition-colors hover:text-gold-soft"
            >
              {featuredOnText}
            </a>
          ) : (
            <div className="text-xs uppercase tracking-wider text-ivory/70">
              {featuredOnText}
            </div>
          )}
          {BUSINESS.reviews.tripadvisor && (
            <>
              <span className="hidden h-4 w-px bg-ivory/30 sm:block" />
              <a
                href={BUSINESS.reviews.tripadvisor}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs uppercase tracking-wider text-ivory/70 transition-colors hover:text-gold-soft"
              >
                TripAdvisor
              </a>
            </>
          )}
        </motion.div>
      </motion.div>

      {/* Scroll cue */}
      <motion.button
        onClick={() => document.getElementById("about")?.scrollIntoView({ behavior: "smooth" })}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.5, duration: 0.8 }}
        className="absolute bottom-6 left-1/2 z-40 -translate-x-1/2 text-ivory/70 transition-colors hover:text-ivory focus-ring"
        aria-label="Scroll to discover more"
      >
        <motion.div
          animate={{ y: [0, 8, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          className="flex flex-col items-center gap-1"
        >
          <span className="font-display text-[10px] uppercase tracking-[0.3em]">Scroll</span>
          <ChevronDown className="h-4 w-4" />
        </motion.div>
      </motion.button>

      {/* Slider navigation dots — 44px touch targets (a11y audit: the old
          bare 8px dot was the page's single sub-44px interactive element;
          the visible pill stays small, the hit area is thumb-sized). */}
      {allImages.length > 1 && (
        <div className="absolute bottom-24 left-1/2 z-50 flex -translate-x-1/2 gap-1">
          {allImages.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrentSlide(i)}
              className="grid h-11 w-11 place-items-center"
              aria-label={`Go to slide ${i + 1}`}
              aria-current={i === currentSlide}
            >
              <span
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === currentSlide ? "w-8 bg-gold" : "w-2 bg-ivory/40 hover:bg-ivory/70"
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Trust badge strip shown just below hero on scroll. */
export function TrustBadges() {
  // Breakfast wording derives from the SINGLE policy in site.config so the
  // badge, rooms note and FAQ can never contradict each other.
  const breakfastBadge = BUSINESS.breakfastIncluded
    ? { label: "Satvik Breakfast", sub: "Pure vegetarian, daily included" }
    : { label: "Satvik Kitchen", sub: "Pure vegetarian; breakfast available" };
  const badges = [
    { label: "Best Price Guarantee", sub: "Direct booking, no OTA commission" },
    { label: "Free Cancellation", sub: "Up to 72 hours before check-in" },
    { label: "Late Check-out", sub: "Complimentary till 1 PM on request" },
    breakfastBadge,
  ];
  return (
    <div className="relative z-30 -mt-px border-y border-gold/20 bg-teal text-ivory">
      <div className="mx-auto grid max-w-7xl grid-cols-1 divide-y divide-ivory/10 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {badges.map((b, i) => (
          <motion.div
            key={b.label}
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08, duration: 0.6 }}
            className="px-6 py-5 text-center lg:text-left"
          >
            <div className="font-serif text-base font-semibold text-gold-soft">{b.label}</div>
            <div className="mt-1 font-display text-xs text-ivory/70">{b.sub}</div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
