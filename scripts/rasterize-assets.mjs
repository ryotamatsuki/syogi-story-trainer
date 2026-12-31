import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const sourceDir = path.resolve("src/assets/generated");
const outDir = path.resolve("src/assets/generated/raster");

const files = [
  "characters/fu_ponta/portrait_default.svg",
  "characters/fu_ponta/portrait_happy.svg",
  "characters/fu_ponta/portrait_thinking.svg",
  "characters/gin_shinobi/portrait_default.svg",
  "characters/gin_shinobi/portrait_happy.svg",
  "characters/gin_shinobi/portrait_thinking.svg",
  "backgrounds/home-dojo.svg",
  "backgrounds/bogin-village.svg",
  "events/forest-event.svg",
  "events/silver-event.svg",
  "events/castle-event.svg",
  "events/mate-event.svg",
  "badges/bogin-badge.svg",
  "badges/first-win-badge.svg",
  "badges/review-badge.svg"
];

await fs.mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

for (const file of files) {
  const svg = await fs.readFile(path.join(sourceDir, file), "utf8");
  const baseName = file.replace(/[\\/]/g, "-").replace(/\.svg$/i, "");
  const result = await page.evaluate(async (svgText) => {
    const blob = new Blob([svgText], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    const width = image.naturalWidth || 1024;
    const height = image.naturalHeight || 1024;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas context unavailable");
    context.drawImage(image, 0, 0, width, height);
    URL.revokeObjectURL(url);
    return {
      png: canvas.toDataURL("image/png").split(",")[1],
      webp: canvas.toDataURL("image/webp", 0.92).split(",")[1]
    };
  }, svg);

  await fs.writeFile(path.join(outDir, `${baseName}.png`), Buffer.from(result.png, "base64"));
  await fs.writeFile(path.join(outDir, `${baseName}.webp`), Buffer.from(result.webp, "base64"));
}

await browser.close();
console.log(`Rasterized ${files.length} SVG assets to PNG/WebP.`);
