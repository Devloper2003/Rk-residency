/**
 * codemod-seo-metadata-2.mjs — second pass: experiences / offers / blog
 * listing pages → buildPageMetadata(). One-time, idempotent.
 */
import { readFileSync, writeFileSync } from "node:fs";

const ROOT = "/home/z/my-project/site/src/app";

const PAGES = [
  { key: "experiences", file: "experiences/page.tsx", path: "/experiences", image: "/images/yamuna-aarti.webp" },
  { key: "offers", file: "offers/page.tsx", path: "/offers", image: "/images/hero-vrindavan.webp" },
  { key: "blog", file: "blog/page.tsx", path: "/blog", image: "/images/marigold-garland.webp" },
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
  if (!re.test(src)) { console.error(`!! block not found: ${p.file}`); continue; }
  src = src.replace(re, genBlock);
  src = src.replace('import { absUrl, pageOpenGraph, pageTwitter } from "@/lib/seo";\n', 'import { buildPageMetadata } from "@/lib/seo-manager";\n');
  writeFileSync(file, src);
  console.log(`✓ wired: ${p.file}`);
}
console.log("done");
