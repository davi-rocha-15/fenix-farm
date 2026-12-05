// Renders the PWA icons from the PhoenixMark paths: `pnpm icons`.
// Output goes to public/icons/ and src/app/icon.svg (favicon).
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { PHOENIX_PATHS } from "../src/components/brand/phoenix-mark";
import { BRAND } from "../src/app/manifest";

const GOLD_LIGHT = "#f6d27a";
const EMBER = "#d9622b";

/** The mark on the brand background; `scale` is the share of the canvas the mark spans. */
function iconSvg(scale: number, { layered = true, rounded = false } = {}) {
  const size = 64 / scale;
  const offset = (size - 64) / 2;
  const layers = layered
    ? `<pattern id="layers" width="64" height="2.4" patternUnits="userSpaceOnUse"><rect width="64" height="1.8" fill="white"/></pattern>
       <mask id="m"><rect width="64" height="64" fill="url(#layers)"/></mask>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-offset} ${-offset} ${size} ${size}">
  <defs>
    <linearGradient id="fire" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${GOLD_LIGHT}"/>
      <stop offset="55%" stop-color="${BRAND.gold}"/>
      <stop offset="100%" stop-color="${EMBER}"/>
    </linearGradient>
    ${layers}
  </defs>
  <rect x="${-offset}" y="${-offset}" width="${size}" height="${size}" rx="${rounded ? size * 0.22 : 0}" fill="${BRAND.background}"/>
  <g fill="url(#fire)"${layered ? ' mask="url(#m)"' : ""}>${PHOENIX_PATHS.map((d) => `<path d="${d}"/>`).join("")}</g>
</svg>`;
}

async function main() {
  mkdirSync("public/icons", { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();

  const targets: Array<{ file: string; px: number; svg: string }> = [
    { file: "public/icons/icon-192.png", px: 192, svg: iconSvg(0.72) },
    { file: "public/icons/icon-512.png", px: 512, svg: iconSvg(0.72) },
    // Maskable: launchers crop to a circle; keep the mark inside the 80% safe zone.
    { file: "public/icons/icon-maskable-512.png", px: 512, svg: iconSvg(0.56) },
    // iOS rounds the corners itself and ignores transparency.
    { file: "public/icons/apple-touch-icon.png", px: 180, svg: iconSvg(0.68) },
  ];

  for (const { file, px, svg } of targets) {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(
      `<html><body style="margin:0;background:${BRAND.background}"><img style="display:block;width:${px}px;height:${px}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}"></body></html>`,
    );
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: px, height: px } });
    console.log(`wrote ${file}`);
  }
  await browser.close();

  // Browser tab favicon: unlayered (stripes are mush at 16 px), rounded tile.
  writeFileSync("src/app/icon.svg", iconSvg(0.8, { layered: false, rounded: true }) + "\n");
  console.log("wrote src/app/icon.svg");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
