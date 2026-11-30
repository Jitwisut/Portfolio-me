// Generates AVIF + WebP previews (1920w / 960w) from the PNG screenshots.
// Run: node scripts/optimize-images.mjs
import sharp from "sharp";
import { readdir, mkdir } from "node:fs/promises";
import path from "node:path";

const src = "public/images/projects";
const out = path.join(src, "opt");
await mkdir(out, { recursive: true });
for (const file of await readdir(src)) {
  if (!file.endsWith(".png")) continue;
  const base = file.replace(/\.png$/, "");
  for (const w of [1920, 960]) {
    const img = sharp(path.join(src, file)).resize({ width: w, withoutEnlargement: true });
    await img.clone().avif({ quality: 55 }).toFile(path.join(out, `${base}-${w}.avif`));
    await img.clone().webp({ quality: 78 }).toFile(path.join(out, `${base}-${w}.webp`));
  }
  console.log("ok", base);
}
