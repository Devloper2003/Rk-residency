/**
 * codemod-seo-metadata.mjs — one-time migration: switch every static page's
 * `export const metadata` to `generateMetadata()` backed by buildPageMetadata
 * (Admin → SEO Manager overrides + code fallbacks + self-canonicals).
 * Idempotent: skips files already converted.
 */
import { readFileSync, writeFileSync } from "node:fs";

const ROOT = "/home/z/my-project/site/src/app";

// pageKey → { file, path, image }
const PAGES = [
  { key: "home", file: "(home)/page.tsx", path: "/", image: "/images/hero-vrindavan.webp" },
  { key: "rooms", file: "rooms/page.tsx", path: "/rooms", image: "/images/heritage-room.webp" },
  { key: "dining", file: "dining/page.tsx", path: "/dining", image: "/images/satvik-dining.webp" },
  { key: "gallery", file: "gallery/page.tsx", path: "/gallery", image: "/images/marigold-garland.webp" },
  { key: "about", file: "about/page.tsx", path: "/about", image: "/images/heritage-room.webp" },
  { key: "contact", file: "contact/page.tsx", path: "/contact", image: "/images/hero-vrindavan.webp" },
  { key: "festivals", file: "festivals/page.tsx", path: "/festivals", image: "/images/marigold-garland.webp" },
  { key: "privacy-policy", file: "privacy-policy/page.tsx", path: "/privacy-policy", image: "/images/hero-vrindavan.webp" },
  { key: "terms-and-conditions", file: "terms-and-conditions/page.tsx", path: "/terms-and-conditions", image: "/images/hero-vrindavan.webp" },
  { key: "cancellation-policy", file: "cancellation-policy/page.tsx", path: "/cancellation-policy", image: "/images/hero-vrindavan.webp" },
];

// Keep files that still need the seo helpers elsewhere (none today) — we swap
// the import line wholesale because these pages only used it for metadata.
const OLD_IMPORTS = [
  'import { absUrl, pageOpenGraph, pageTwitter } from "@/lib/seo";',
  'import { absUrl, titledPageTitle, seoDescription, pageOpenGraph, pageTwitter } from "@/lib/seo";',
  'import { absUrl, pageOpenGraph, pageTwitter } from "@/lib/seo";\n',
];

for (const p of PAGES) {
  const file = `${ROOT}/${p.file}`;
  let src = readFileSync(file, "utf8");
  if (src.includes("buildPageMetadata")) {
    console.log(`skip (already wired): ${p.file}`);
    continue;
  }

  const genBlock = `export async function generateMetadata(): Promise<Metadata> {
  // DB-driven SEO: Admin → SEO Manager values override these code defaults.
  return buildPageMetadata({
    pageKey: "${p.key}",
    path: "${p.path}",
    fallbackTitle: pageTitle,
    fallbackDescription: pageDescription,
    fallbackImage: "${p.image}",
  });
}`;

  const re = /export const metadata: Metadata = \{[\s\S]*?\n\};/;
  if (!re.test(src)) {
    console.error(`!! metadata block not found: ${p.file}`);
    continue;
  }
  src = src.replace(re, genBlock);

  // Swap import: drop seo helper import, add seo-manager import.
  let swapped = false;
  for (const old of OLD_IMPORTS) {
    if (src.includes(old)) {
      src = src.replace(old, 'import { buildPageMetadata } from "@/lib/seo-manager";\n');
      swapped = true;
      break;
    }
  }
  if (!swapped) {
    // Fallback: inject after the last import line.
    const lines = src.split("\n");
    let lastImport = 0;
    lines.forEach((l, i) => { if (l.startsWith("import ")) lastImport = i; });
    lines.splice(lastImport + 1, 0, 'import { buildPageMetadata } from "@/lib/seo-manager";');
    src = lines.join("\n");
    // Remove now-unused seo imports if present
    src = src.replace('import { absUrl, pageOpenGraph, pageTwitter } from "@/lib/seo";\n', "");
    src = src.replace('import { absUrl, pageOpenGraph, pageTwitter } from "@/lib/seo";', "");
  }
  // Metadata type import must stay only if still referenced.
  if (!/Metadata/.test(src.replace("import type { Metadata } from \"next\";", ""))) {
    src = src.replace('import type { Metadata } from "next";\n', "");
    src = src.replace('import type { Metadata } from "next";', "");
  }

  writeFileSync(file, src);
  console.log(`✓ wired generateMetadata: ${p.file}`);
}
console.log("done");
