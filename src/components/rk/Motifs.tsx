"use client";

import { motion } from "framer-motion";
import { useSettingValue } from "@/lib/site-content";

/**
 * RK Residency brand monogram — a stylized peacock + lotus emblem
 * rendered as inline SVG so it scales crisply and inherits currentColor.
 *
 * If the admin uploads a custom logo (SiteSetting `logo_image_url`), that
 * image is rendered instead of the inline SVG. Falls back to the inline
 * SVG on first render (SSR-safe) and while settings are loading.
 */
export function Logo({
  className = "",
  size = 40,
}: {
  className?: string;
  size?: number;
}) {
  const logoUrl = useSettingValue("logo_image_url", "");

  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt="RK Residency"
        width={size}
        height={size}
        className={className}
        style={{ objectFit: "contain" }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role="img"
      aria-label="RK Residency"
    >
      {/* Outer jharokha arch */}
      <path
        d="M32 4 C20 4 12 12 12 24 L12 60 L52 60 L52 24 C52 12 44 4 32 4 Z"
        stroke="currentColor"
        strokeWidth="2.2"
        fill="none"
        opacity="0.45"
      />
      {/* Peacock feather eye */}
      <ellipse cx="32" cy="26" rx="9" ry="12" fill="currentColor" opacity="0.18" />
      <ellipse cx="32" cy="26" rx="5.2" ry="7" fill="currentColor" opacity="0.5" />
      <circle cx="32" cy="26" r="2.4" fill="currentColor" />
      {/* Lotus base */}
      <path
        d="M16 48 C20 44 24 44 26 48 C28 44 30 44 32 48 C34 44 36 44 38 48 C40 44 44 44 48 48 L48 56 L16 56 Z"
        fill="currentColor"
        opacity="0.6"
      />
      {/* RK wordmark hint */}
      <text
        x="32"
        y="58"
        textAnchor="middle"
        fontFamily="serif"
        fontSize="6"
        fontWeight="700"
        letterSpacing="0.8"
        fill="currentColor"
        opacity="0.9"
      >
        RK
      </text>
    </svg>
  );
}

/** Animated diya (oil lamp) — for hero accents & booking confirmation. */
export function Diya({ className = "", size = 40 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 48"
      fill="none"
      className={className}
      role="img"
      aria-hidden="true"
    >
      {/* Flame */}
      <motion.g
        style={{ originX: "20px", originY: "22px" }}
        animate={{ scale: [1, 0.97, 1.04, 0.98, 1], rotate: [0, -1.5, 1, -0.8, 0] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
      >
        <path
          d="M20 4 C23 10 24 14 24 18 C24 22 22 24 20 24 C18 24 16 22 16 18 C16 14 17 10 20 4 Z"
          fill="url(#flameGrad)"
        />
      </motion.g>
      {/* Diya bowl */}
      <path
        d="M4 30 C4 36 12 42 20 42 C28 42 36 36 36 30 L34 30 C34 33 28 36 20 36 C12 36 6 33 6 30 Z"
        fill="currentColor"
        opacity="0.85"
      />
      <ellipse cx="20" cy="30" rx="16" ry="3.4" fill="currentColor" opacity="0.45" />
      <defs>
        <linearGradient id="flameGrad" x1="20" y1="4" x2="20" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBF6EC" />
          <stop offset="0.4" stopColor="#C7A250" />
          <stop offset="1" stopColor="#a8843a" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Lotus line-art motif — used as section ornament.
 * SEO audit fix (Dec 2026): renders a single <use> reference into the shared
 * IconSprite defs instead of inlining 6 path nodes per instance — the lotus
 * appeared 53× on the homepage (~50KB + ~320 DOM nodes of duplicated markup).
 */
export function Lotus({ className = "", size = 28 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <use href="#rk-lotus" />
    </svg>
  );
}

/**
 * Shared SVG sprite definitions — rendered ONCE in the root layout so every
 * icon on the site can reference it via <use href="#rk-*">. This removes
 * hundreds of duplicated <path> nodes from the initial HTML (SEOmator audit
 * Dec 2026: 312 inline SVGs = 171KB of a 389KB page).
 * Keep width/height 0 (not display:none) — display:none breaks <use> in
 * some engines; a zero-size absolutely-positioned svg is invisible but the
 * defs stay referencable.
 */
export function IconSprite() {
  return (
    <svg
      width={0}
      height={0}
      style={{ position: "absolute" }}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <symbol id="rk-lotus" viewBox="0 0 64 40">
          <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M32 4 C28 14 28 24 32 34 C36 24 36 14 32 4 Z" fill="currentColor" fillOpacity="0.15" />
            <path d="M32 10 C22 14 14 22 12 32 C22 32 30 30 32 26" fill="currentColor" fillOpacity="0.1" />
            <path d="M32 10 C42 14 50 22 52 32 C42 32 34 30 32 26" fill="currentColor" fillOpacity="0.1" />
            <path d="M32 18 C20 22 12 28 10 36 C22 36 30 34 32 30" />
            <path d="M32 18 C44 22 52 28 54 36 C42 36 34 34 32 30" />
          </g>
        </symbol>
        <symbol id="rk-star" viewBox="0 0 24 24">
          <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.123 2.123 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
        </symbol>
        <symbol id="rk-quote" viewBox="0 0 24 24">
          <path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z" />
          <path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z" />
        </symbol>
        <symbol id="rk-badge-check" viewBox="0 0 24 24">
          <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
          <path d="m9 12 2 2 4-4" />
        </symbol>
      </defs>
    </svg>
  );
}

/** Generic icon that references a sprite symbol (#rk-*). */
export function SpriteIcon({
  id,
  className = "",
  label,
}: {
  id: string;
  className?: string;
  label?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <use href={`#${id}`} />
    </svg>
  );
}

/**
 * Static 5-star rating row as ONE svg — replaces the previous 5 separate
 * lucide <Star> svgs per rating (90 stars were inlined on the homepage by
 * the review marquee alone). Visual spacing mirrors the old flex gap-1.
 */
export function Stars({
  rating,
  max = 5,
  sizePx = 16,
  filledClass = "fill-gold text-gold",
  emptyClass = "text-charcoal/20",
  className = "",
  label,
}: {
  rating: number;
  max?: number;
  sizePx?: number;
  filledClass?: string;
  emptyClass?: string;
  className?: string;
  label?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${max * 28} 24`}
      height={sizePx}
      width={Math.round((max * 28 / 24) * sizePx)}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role="img"
      aria-label={label ?? `Rated ${rating} out of ${max} stars`}
    >
      {Array.from({ length: max }).map((_, i) => (
        <use
          key={i}
          href="#rk-star"
          x={i * 28}
          width={24}
          height={24}
          className={i < rating ? filledClass : emptyClass}
        />
      ))}
    </svg>
  );
}

/** Peacock feather — single decorative quill. */
export function PeacockFeather({ className = "", size = 60 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size * 1.8}
      viewBox="0 0 60 108"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path d="M30 4 L30 100" stroke="currentColor" strokeWidth="1.2" opacity="0.6" />
      <ellipse cx="30" cy="22" rx="14" ry="18" fill="currentColor" opacity="0.12" />
      <ellipse cx="30" cy="22" rx="9" ry="12" fill="currentColor" opacity="0.35" />
      <ellipse cx="30" cy="22" rx="4.5" ry="6.5" fill="currentColor" opacity="0.75" />
      <circle cx="30" cy="22" r="1.8" fill="#0E4C4F" />
      {Array.from({ length: 18 }).map((_, i) => {
        const y = 40 + i * 3;
        const len = 14 - i * 0.6;
        return (
          <g key={i}>
            <path
              d={`M30 ${y} Q${22 - len * 0.4} ${y + 2} ${18 - len * 0.2} ${y + 4}`}
              stroke="currentColor"
              strokeWidth="0.6"
              opacity="0.4"
            />
            <path
              d={`M30 ${y} Q${38 + len * 0.4} ${y + 2} ${42 + len * 0.2} ${y + 4}`}
              stroke="currentColor"
              strokeWidth="0.6"
              opacity="0.4"
            />
          </g>
        );
      })}
    </svg>
  );
}

/** Marigold-garland section divider — a row of small flowers. */
export function SectionDivider({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex items-center justify-center gap-2 ${className}`}
      role="separator"
      aria-orientation="horizontal"
    >
      <span className="h-px w-12 bg-gradient-to-r from-transparent via-gold/60 to-gold/60" />
      <Lotus className="text-gold" size={22} />
      <span className="h-px w-3 bg-gold/40" />
      <Lotus className="text-gold" size={16} />
      <span className="h-px w-3 bg-gold/40" />
      <Lotus className="text-gold" size={22} />
      <span className="h-px w-12 bg-gradient-to-l from-transparent via-gold/60 to-gold/60" />
    </div>
  );
}

/** Small scroll-reveal wrapper using framer-motion. */
export function Reveal({
  children,
  delay = 0,
  y = 24,
  className = "",
  as = "div",
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  as?: "div" | "section" | "li" | "span";
}) {
  const MotionTag = motion[as] as typeof motion.div;
  return (
    <MotionTag
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px 0px -40px 0px" }}
      transition={{ duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </MotionTag>
  );
}

/** Animated counter that runs when scrolled into view. */
export function CountUp({
  end,
  suffix = "",
  prefix = "",
  duration = 1.8,
  className = "",
}: {
  end: number;
  suffix?: string;
  prefix?: string;
  duration?: number;
  className?: string;
}) {
  // Defense in depth: a malformed prop (undefined/NaN from a bad DB row)
  // previously crashed the entire page inside toLocaleString. Coerce to a
  // finite number so a bad stat can never take the site down again.
  const safeEnd = Number.isFinite(Number(end)) ? Number(end) : 0;
  // Decimal stats (e.g. the Google rating 4.8) must not be rounded away by
  // Math.round — keep one decimal place for non-integer values so the count
  // ends on exactly the real figure, never "5".
  const hasDecimal = safeEnd % 1 !== 0;
  const format = (v: number) =>
    hasDecimal
      ? Number(v.toFixed(1)).toLocaleString("en-IN")
      : Math.round(v).toLocaleString("en-IN");
  return (
    <motion.span
      className={className}
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4 }}
    >
      <motion.span
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        onViewportEnter={(entry) => {
          if (!entry) return;
          const node = entry.target as HTMLElement;
          const span = node.querySelector<HTMLElement>("[data-count]");
          if (!span || span.dataset.done === "1") return;
          span.dataset.done = "1";
          const start = performance.now();
          const animate = (now: number) => {
            const p = Math.min(1, (now - start) / (duration * 1000));
            const eased = 1 - Math.pow(1 - p, 3);
            span.textContent = `${prefix}${format(safeEnd * eased)}${suffix}`;
            if (p < 1) requestAnimationFrame(animate);
          };
          requestAnimationFrame(animate);
        }}
      >
        <span data-count>
          {/* Server-side real value (SEO + no-JS): crawlers and users without
              JavaScript see the FINAL number, not "0". The viewport animation
              still replays 0 → end on the client when scrolled into view. */}
          {prefix}{safeEnd.toLocaleString("en-IN")}{suffix}
        </span>
      </motion.span>
    </motion.span>
  );
}
