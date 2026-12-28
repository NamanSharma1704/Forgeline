/**
 * Makes every raster icon from the one master picture, scripts/emblem.png (transparent, 1024 px high):
 *
 *   src/app/apple-icon.png        180 px, full bleed (iOS adds its own rounding)
 *   public/icons/icon-192.png     manifest, purpose "any"
 *   public/icons/icon-512.png     manifest, purpose "any"
 *   public/icons/maskable-512.png manifest, purpose "maskable": the emblem inside the safe zone
 *   public/icons/emblem.webp      the header's, at three times its 36 px
 *
 * The favicon, src/app/icon.svg, is not made here: the detail blurs at 16 px, so it is a simple twin
 * drawn by hand. Run with `node scripts/make-icons.mjs` after changing the master. sharp is a dev
 * dependency.
 */

import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const GROUND = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
  <linearGradient id="g" x2="0" y2="1"><stop stop-color="#1b1420"/><stop offset="1" stop-color="#0c0610"/></linearGradient>
  <rect width="1024" height="1024" fill="url(#g)"/>
</svg>`);

/** `fill` is how much of the square's height the emblem takes; small icons are lit a little brighter. */
async function icon(file, size, fill, brightness = 1) {
  const emblem = await sharp(at('scripts/emblem.png'))
    .resize({ height: Math.round(1024 * fill) })
    .modulate({ brightness })
    .toBuffer();
  const square = await sharp(GROUND).composite([{ input: emblem }]).png().toBuffer();
  await sharp(square).resize(size, size).sharpen({ sigma: 0.6 }).removeAlpha().toFile(at(file));
}

await icon('src/app/apple-icon.png', 180, 0.84);
await icon('public/icons/icon-192.png', 192, 0.92);
await icon('public/icons/icon-512.png', 512, 0.88);
await icon('public/icons/maskable-512.png', 512, 0.66);
await icon('public/icons/emblem.webp', 108, 0.96, 1.12);
