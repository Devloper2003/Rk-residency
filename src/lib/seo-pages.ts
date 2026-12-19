/**
 * seo-pages.ts — registry of every SEO-manageable page on the site.
 *
 * This is the SINGLE LIST the SEO Manager (admin panel), the audit engine
 * and the sitemap all agree on. Each entry defines a stable `pageKey`
 * (used as the SeoMeta row key) plus the code-default title/description
 * that the page falls back to when the admin has not saved an override.
 *
 * Kept free of server-only imports (no `db`) so client components can
 * import it for labels/grouping.
 */

export type SeoPageKind = "static" | "room" | "blog" | "offer" | "experience" | "location";

export type SeoPageDef = {
  /** Stable SeoMeta.pageKey. Static: the key itself. Dynamic: "room:<slug>" etc. */
  pageKey: string;
  /** Canonical path used for the self-referencing canonical + sitemap. */
  path: string;
  kind: SeoPageKind;
  /** Admin UI grouping: Static Pages / Rooms / Blog / Offers / Experiences / Locations */
  group: "Static Pages" | "Rooms" | "Blog" | "Offers" | "Experiences" | "Locations";
  /** Human label in the admin list. */
  label: string;
  defaultTitle: string;
  defaultDescription: string;
  /** Default OG/social image (relative or absolute). */
  defaultImage?: string;
  /** Default H1 (when the page renders one — used by the audit). */
  defaultH1?: string;
  /** og:type article (blog posts). */
  article?: boolean;
};

/** The five curated temple experiences (static data — src/lib/experiences-data.ts). */
export const EXPERIENCE_SLUGS = [
  "banke-bihari-mandir",
  "iskcon-krishna-balaram",
  "prem-mandir",
  "nidhivan",
  "yamuna-aarti-keshi-ghat",
] as const;

/** Static pages — every public route that renders an HTML document. */
export const SEO_PAGES: SeoPageDef[] = [
  {
    pageKey: "home",
    path: "/",
    kind: "static",
    group: "Static Pages",
    label: "Homepage",
    defaultTitle: "Hotel near Prem Mandir & ISKCON, Vrindavan | RK Residency",
    defaultDescription:
      "Clean, family-friendly rooms near Prem Mandir & ISKCON Vrindavan. Satvik breakfast, serene AC rooms, honest direct-booking rates in Kailash Nagar, Vrindavan.",
    defaultImage: "/images/hero-vrindavan.webp",
    defaultH1: "Hotel Near Prem Mandir & ISKCON, Vrindavan",
  },
  {
    pageKey: "rooms",
    path: "/rooms",
    kind: "static",
    group: "Static Pages",
    label: "Rooms — listing",
    defaultTitle: "Rooms & Suites at RK Residency Vrindavan",
    defaultDescription:
      "Explore the Deluxe Room, Suite and Triple Bedroom at RK Residency Vrindavan — book direct, 1.6 km from ISKCON Vrindavan.",
    defaultImage: "/images/heritage-room.webp",
    defaultH1: "Rooms & Suites",
  },
  {
    pageKey: "experiences",
    path: "/experiences",
    kind: "static",
    group: "Static Pages",
    label: "Experiences — listing",
    defaultTitle: "Vrindavan Temple Experiences & Darshan Guide | RK Residency",
    defaultDescription:
      "Curated darshan guides for Banke Bihari, ISKCON, Prem Mandir, Nidhivan and the Yamuna aarti — timings, best hours and concierge assistance.",
    defaultH1: "Vrindavan Experiences",
  },
  {
    pageKey: "dining",
    path: "/dining",
    kind: "static",
    group: "Static Pages",
    label: "Dining",
    defaultTitle: "Satvik Dining in Vrindavan | RK Residency",
    defaultDescription:
      "Pure vegetarian satvik dining — no onion, no garlic, cooked in desi ghee with produce from Braj farms.",
    defaultH1: "Satvik Dining",
  },
  {
    pageKey: "gallery",
    path: "/gallery",
    kind: "static",
    group: "Static Pages",
    label: "Gallery",
    defaultTitle: "Photo Gallery | RK Residency Vrindavan",
    defaultDescription:
      "Step inside RK Residency — heritage interiors, temple rituals and the changing colours of Vrindavan through the year.",
    defaultH1: "Gallery",
  },
  {
    pageKey: "blog",
    path: "/blog",
    kind: "static",
    group: "Static Pages",
    label: "Blog — listing",
    defaultTitle: "The Braj Journal — Vrindavan Guides & Festival Calendar | RK Residency",
    defaultDescription:
      "Temple guides, festival calendars and local tips from our resident scholars and concierge team.",
    defaultH1: "The Braj Journal",
  },
  {
    pageKey: "offers",
    path: "/offers",
    kind: "static",
    group: "Static Pages",
    label: "Offers — listing",
    defaultTitle: "Offers & Festival Packages | RK Residency Vrindavan",
    defaultDescription:
      "Sacred-season packages at RK Residency — festival stays and pilgrim savers, thoughtfully packaged with honest pricing.",
    defaultH1: "Offers & Festival Packages",
  },
  {
    pageKey: "about",
    path: "/about",
    kind: "static",
    group: "Static Pages",
    label: "About",
    defaultTitle: "About RK Residency — Our Story in Vrindavan",
    defaultDescription:
      "A family-run stay in Kailash Nagar, Vrindavan — founded as a tribute to Late Shri Ravi Karan Singh, welcoming every guest as a visiting deity.",
    defaultH1: "About RK Residency",
  },
  {
    pageKey: "contact",
    path: "/contact",
    kind: "static",
    group: "Static Pages",
    label: "Contact",
    defaultTitle: "Contact & Directions | RK Residency Vrindavan",
    defaultDescription:
      "Call, WhatsApp or email RK Residency, Kailash Nagar, Vrindavan — directions, distances and front-desk timings.",
    defaultH1: "Contact Us",
  },
  {
    pageKey: "festivals",
    path: "/festivals",
    kind: "static",
    group: "Static Pages",
    label: "Festival Calendar",
    defaultTitle: "Vrindavan Festival Calendar — Braj Events | RK Residency",
    defaultDescription:
      "The Braj festival year at a glance — Janmashtami, Holi, Radhashtami and more, with stay-planning tips for each.",
    defaultH1: "Braj Festival Calendar",
  },
  {
    pageKey: "privacy-policy",
    path: "/privacy-policy",
    kind: "static",
    group: "Static Pages",
    label: "Privacy Policy",
    defaultTitle: "Privacy Policy | RK Residency Vrindavan",
    defaultDescription: "How RK Residency collects, uses and protects guest data.",
  },
  {
    pageKey: "terms-and-conditions",
    path: "/terms-and-conditions",
    kind: "static",
    group: "Static Pages",
    label: "Terms & Conditions",
    defaultTitle: "Terms & Conditions | RK Residency Vrindavan",
    defaultDescription: "Booking terms, payment modes and stay policies of RK Residency.",
  },
  {
    pageKey: "cancellation-policy",
    path: "/cancellation-policy",
    kind: "static",
    group: "Static Pages",
    label: "Cancellation Policy",
    defaultTitle: "Cancellation Policy | RK Residency Vrindavan",
    defaultDescription:
      "Free cancellation up to 72 hours before check-in; festival-period windows and refund timelines explained.",
  },
  {
    pageKey: "data-deletion",
    path: "/data-deletion",
    kind: "static",
    group: "Static Pages",
    label: "Data Deletion Policy",
    defaultTitle: "Data Deletion Policy | RK Residency Vrindavan",
    defaultDescription: "How to request deletion of your personal data held by RK Residency Vrindavan.",
  },
  {
    pageKey: "editorial-policy",
    path: "/editorial-policy",
    kind: "static",
    group: "Static Pages",
    label: "Editorial Policy",
    defaultTitle: "Editorial Policy | RK Residency Vrindavan",
    defaultDescription: "How content on this site is written, reviewed and kept accurate — real data only, owner-reviewed.",
  },
];

/** Build a dynamic SeoPageDef at runtime (rooms/blog/offers/experiences/locations). */
export function dynamicSeoPage(opts: {
  kind: "room" | "blog" | "offer" | "experience" | "location";
  slug: string;
  label: string;
  path: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultImage?: string;
  defaultH1?: string;
  article?: boolean;
}): SeoPageDef {
  const keyPrefix = opts.kind === "room" ? "room" : opts.kind === "blog" ? "blog" : opts.kind === "offer" ? "offer" : opts.kind === "experience" ? "experience" : "location";
  const group: SeoPageDef["group"] =
    opts.kind === "room" ? "Rooms" : opts.kind === "blog" ? "Blog" : opts.kind === "offer" ? "Offers" : opts.kind === "experience" ? "Experiences" : "Locations";
  return {
    pageKey: `${keyPrefix}:${opts.slug}`,
    path: opts.path,
    kind: opts.kind,
    group,
    label: opts.label,
    defaultTitle: opts.defaultTitle,
    defaultDescription: opts.defaultDescription,
    defaultImage: opts.defaultImage,
    defaultH1: opts.defaultH1,
    article: opts.article,
  };
}

/** Human-readable pageKey → label helper for the admin UI. */
export function pageKeyLabel(key: string): string {
  if (key.includes(":")) {
    const [, slug] = key.split(":");
    return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return SEO_PAGES.find((p) => p.pageKey === key)?.label || key;
}
