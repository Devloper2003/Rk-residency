"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion";
import { Lotus, PeacockFeather, CountUp, Reveal, SectionDivider } from "./Motifs";

import { useContentValue, parseJsonArray } from "@/lib/site-content";
import { BUSINESS } from "@/lib/site.config";
import { realDistanceCopy, healStatsRow } from "@/lib/copy-normalize";

// Stats are derived from site.config (single source of truth) — the walk
// time to Banke Bihari comes from BUSINESS.distances, the years counter from
// BUSINESS.establishedYear, so no hardcoded contradictions are possible.
const bankeBihariWalkMins =
  parseInt((BUSINESS.distances.bankeBihari.time.match(/(\d+)\s*min walk/) || [])[1] || "", 10) || 0;
const yearsOfHospitality =
  new Date().getFullYear() - BUSINESS.establishedYear;

export function About({ roomsTotal }: { roomsTotal?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const label = useContentValue("about.label", "Our Story");
  // /about H1 keyword lines — DB rows heal through realDistanceCopy (the
  // stored "A heritage hotel in" row becomes "A peaceful stay in").
  const titleLine1 = realDistanceCopy(useContentValue("about.title_line1", "A peaceful stay in"));
  const titleLine2 = realDistanceCopy(useContentValue("about.title_line2", "holy Vrindavan"));
  const bodyP1 = useContentValue("about.body_p1", "");
  const bodyP2 = useContentValue("about.body_p2", "");
  const founderQuote = useContentValue("about.founder_quote", "");
  const founderName = useContentValue("about.founder_name", "");
  const image = useContentValue("about.image", "/uploads/rk-residency-vrindavan-heritage-room.webp");
  // Heal an old DB alt row ("Heritage luxury room") at render time — the
  // source row is fixed by scripts/sync-real-claims-content.ts.
  const imageAlt = realDistanceCopy(useContentValue("about.image_alt", "Guest room"));
  const imageCaptionLabel = useContentValue("about.image_caption_label", "Heart of Vrindavan");
  const imageCaptionSub = useContentValue("about.image_caption_sub", "Heart of Vrindavan");
  // Audit H2 — only VERIFIABLE stats: years (from establishedYear), rooms
  // (live DB inventory passed down from the server page) and walk time
  // (site.config). The unsourced "48,000+ devotees hosted" counter and the
  // wrong "35 rooms" were removed. Re-add a guest counter ONLY with a real,
  // documentable number.
  const stats = [
    { end: yearsOfHospitality, suffix: "", label: "Years of Braj hospitality" },
    ...(roomsTotal ? [{ end: roomsTotal, suffix: "", label: "Rooms & suites" }] : []),
    { end: bankeBihariWalkMins, suffix: "", label: "Min walk to Banke Bihari Mandir" },
  ];
  // Empty DB value must NOT wipe the row (parseJsonArray returns [] for "[]").
  const parsedStats = parseJsonArray(useContentValue("about.stats", "[]"), stats);
  // ⚠️ Shape normalization — the admin Content tab saves stats as
  // {value, suffix, label} (e.g. value: "48,000"), while this component's
  // fallback uses the legacy {end, suffix, label} shape. Reading s.end on a
  // DB row returned undefined and crashed the WHOLE homepage inside CountUp
  // ("Cannot read properties of undefined (reading 'toLocaleString')").
  // Normalize BOTH shapes: strip thousands separators, coerce to a finite
  // number, and never let a bad row take the page down.
  // ⚠️ healStatsRow — the DB row still carries the fabricated counters
  // (35 rooms, "48,000+ devotee guests", "4 Temples within 1 km"); when any
  // of them is present the row is discarded wholesale and these verifiable
  // stats render instead (owner rule: numbers hatao ya sach karo).
  const aboutStats = healStatsRow(parsedStats, stats).map((raw) => {
    const s = raw as { end?: unknown; value?: unknown; suffix?: unknown; label?: unknown };
    const numeric = Number(String(s.end ?? s.value ?? "").replace(/,/g, "").trim());
    return {
      end: Number.isFinite(numeric) ? numeric : 0,
      suffix: typeof s.suffix === "string" ? s.suffix : "",
      label: typeof s.label === "string" ? s.label : "",
    };
  });
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const imageY = useTransform(scrollYProgress, [0, 1], [prefersReducedMotion ? 0 : -60, prefersReducedMotion ? 0 : 60]);
  const textY = useTransform(scrollYProgress, [0, 1], [prefersReducedMotion ? 0 : 40, prefersReducedMotion ? 0 : -40]);

  return (
    <section
      id="about"
      ref={ref}
      className="relative overflow-hidden bg-ivory py-24 lg:py-32"
    >
      {/* Decorative peacock feather */}
      <PeacockFeather
        size={120}
        className="pointer-events-none absolute -left-8 top-16 hidden text-teal/15 lg:block"
      />
      <PeacockFeather
        size={90}
        className="pointer-events-none absolute -right-4 bottom-24 hidden rotate-180 text-marsala/15 lg:block"
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section header */}
        <div className="mb-16 text-center">
          <Reveal>
            <div className="mb-3 flex items-center justify-center gap-2 text-gold-deep">
              <Lotus size={18} />
              <span className="font-display text-xs uppercase tracking-[0.32em]">
                Our Story
              </span>
              <Lotus size={18} />
            </div>
          </Reveal>
          <Reveal delay={0.05}>
            {/* /about-section H1 lines — rendered from the healed DB rows
                (realDistanceCopy maps a stored "A divine home on the" /
                "Braj bhoomi" pair to the de-heritaged keyword lines). The
                old hardcoded poetic H2 is gone. */}
            <h2 className="font-serif text-3xl font-semibold leading-tight text-charcoal sm:text-5xl lg:text-6xl">
              {titleLine1}
              <br />
              <span className="text-teal italic">{titleLine2}</span>
            </h2>
          </Reveal>
        </div>

        {/* Split screen */}
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          {/* Left: Image with parallax + jharokha frame */}
          <motion.div style={{ y: imageY }} className="relative">
            <div className="relative">
              {/* Outer arch frame */}
              <div className="relative overflow-hidden rounded-t-[180px] rounded-b-3xl border-4 border-gold/30 shadow-2xl">
                <div className="aspect-[4/5] w-full overflow-hidden">
                  <img
                    src={image}
                    alt={imageAlt}
                    width={1200}
                    height={1500}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-charcoal/40 to-transparent" />
                {/* Bottom caption — year from site.config (single source) */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-charcoal/85 to-transparent px-6 pb-5 pt-12">
                  <div className="font-display text-xs uppercase tracking-[0.28em] text-gold-soft">
                    Heart of Vrindavan · Since {BUSINESS.establishedYear}
                  </div>
                  <div className="font-serif text-lg text-ivory">
                    A Peaceful Retreat in the Heart of Vrindavan.
                  </div>
                </div>
              </div>

              {/* Floating stat card */}
              <motion.div
                initial={{ opacity: 0, scale: 0.85, rotate: -3 }}
                whileInView={{ opacity: 1, scale: 1, rotate: -3 }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, delay: 0.3 }}
                className="absolute -bottom-8 -right-4 w-44 rounded-2xl bg-teal p-5 text-ivory shadow-xl lg:-right-8"
              >
                <div className="font-display text-[10px] uppercase tracking-[0.28em] text-gold-soft">
                  EST. {BUSINESS.establishedYear}
                </div>
                <div className="mt-1 font-serif text-2xl font-semibold">
                  Rated on
                  <br />
                  Google
                </div>
                <div className="mt-2 text-xs text-ivory/70">
                  by guests across India &amp; abroad
                </div>
              </motion.div>
            </div>
          </motion.div>

          {/* Right: Text content */}
          <motion.div style={{ y: textY }}>
            <Reveal>
              <p className="font-serif text-2xl leading-relaxed text-charcoal sm:text-3xl">
                <span className="text-gold-deep">"</span>
                Inspired by the supreme sacrifice of Late Shri Ravi Karan Singh 
                and blessed by the divine grace of Shri Banke Bihari Ji, RK Residency 
                was created to welcome every devotee with warmth, peace, 
                and heartfelt hospitality in the sacred heart of Vrindavan.
                <span className="text-gold-deep">"</span>
              </p>
            </Reveal>

            <Reveal delay={0.1}>
              <div className="mt-6 space-y-4 text-base leading-relaxed text-charcoal-soft">
                <p>
                  Nestled in the Kailash Nagar area of Vrindavan —{" "}
                  {BUSINESS.distances.bankeBihari.km} km from{" "}
                  <a href="/experiences" className="text-teal underline-offset-2 hover:underline">Banke Bihari Mandir</a>
                  {" "}and {BUSINESS.distances.keshiGhat.km} km from the Yamuna ghats at Keshi Ghat — RK Residency 
                  is more than a hotel—it is a sanctuary where faith, 
                  comfort, and hospitality come together. Established in {BUSINESS.establishedYear}, our purpose has always been to create meaningful 
                  experiences for every pilgrim who walks through our doors.
                </p>
                <p>
                From our{" "}
                  <a href="/rooms" className="text-teal underline-offset-2 hover:underline">elegantly designed accommodations</a>
                  {" "}to attentive 
                  service inspired by the spirit of Atithi Devo Bhava,
                  every detail reflects our dedication to making your 
                  stay peaceful, memorable, and worthy of the divine 
                  blessings of Shri Banke Bihari Ji.
                </p>
              </div>
            </Reveal>

            <Reveal delay={0.15}>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#experiences"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById("experiences")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="rounded-full border border-teal/40 px-5 py-2 text-sm font-semibold text-teal transition-all hover:bg-teal hover:text-ivory focus-ring"
                >
                  Discover Vrindavan
                </a>
                <span className="font-display text-xs uppercase tracking-wider text-charcoal-soft">
                  — Shailendra Singh, Founder & Managing Director
                </span>
              </div>
            </Reveal>
          </motion.div>
        </div>

        {/* Stats row */}
        <div className="mt-20">
          <SectionDivider className="mb-12" />
          <div className={`grid grid-cols-2 gap-6 sm:gap-8 ${aboutStats.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
            {aboutStats.map((s, i) => (
              <Reveal key={s.label} delay={i * 0.08}>
                <div className="text-center">
                  <div className="font-serif text-4xl font-bold text-teal sm:text-5xl lg:text-6xl">
                    <CountUp end={s.end} suffix={s.suffix} />
                  </div>
                  <div className="mt-2 font-display text-xs uppercase tracking-[0.2em] text-charcoal-soft sm:text-sm">
                    {s.label}
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
