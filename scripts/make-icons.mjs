/**
 * Makes every raster icon from the one master picture, scripts/emblem.png (transparent, 1024 px high):
 *
 *   public/icons/emblem.webp      the header's, at three times its 36 px
 *   public/icons/icon-192.png     manifest, purpose "any"
 *   public/icons/icon-512.png     manifest, purpose "any"
 *   public/icons/maskable-512.png manifest, purpose "maskable": the emblem inside the safe zone
 *   src/app/apple-icon.png        180 px, full bleed (iOS adds its own rounding)
 *
 * The first three have no ground. The last two need one: Android crops its own shape out of the one, and
 * iOS paints whatever is transparent in the other black.
 *
 * The browser tab's icon, src/app/icon.svg, is drawn by hand: the detail blurs at 16 px, so it is a
 * simple twin. From it comes src/app/favicon.ico (16, 32 and 48 px), for Safari and whatever else does not
 * take an SVG. Run with `node scripts/make-icons.mjs` after changing either. sharp is a dev dependency.
 */

import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const GROUND = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
  <linearGradient id="g" x2="0" y2="1"><stop stop-color="#1b1420"/><stop offset="1" stop-color="#0c0610"/></linearGradient>
  <rect width="1024" height="1024" fill="url(#g)"/>
</svg>`);

const NONE = { create: { width: 1024, height: 1024, channels: 4, background: '#0000' } };

/** `fill` is how much of the square's height the emblem takes; small icons are lit a little brighter. */
async function icon(file, size, fill, { ground = NONE, brightness = 1 } = {}) {
  const emblem = await sharp(at('scripts/emblem.png'))
    .resize({ height: Math.round(1024 * fill) })
    .modulate({ brightness })
    .toBuffer();
  const square = await sharp(ground).composite([{ input: emblem }]).png().toBuffer();
  await sharp(square).resize(size, size).sharpen({ sigma: 0.6 }).toFile(at(file));
}

await icon('public/icons/emblem.webp', 108, 1, { brightness: 1.12 });
await icon('public/icons/icon-192.png', 192, 0.98);
await icon('public/icons/icon-512.png', 512, 0.98);
await icon('public/icons/maskable-512.png', 512, 0.66, { ground: GROUND });
await icon('src/app/apple-icon.png', 180, 0.84, { ground: GROUND });

/** An .ico is a six-byte header, one sixteen-byte entry per picture, then the pictures, here as PNG. */
const sizes = [16, 32, 48];
const pictures = await Promise.all(sizes.map((size) => sharp(at('src/app/icon.svg')).resize(size, size).png().toBuffer()));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
pictures.forEach((picture, i) => {
  const entry = 6 + 16 * i;
  head.writeUInt8(sizes[i], entry);
  head.writeUInt8(sizes[i], entry + 1);
  head.writeUInt16LE(1, entry + 4);
  head.writeUInt16LE(32, entry + 6);
  head.writeUInt32LE(picture.length, entry + 8);
  head.writeUInt32LE(offset, entry + 12);
  offset += picture.length;
});
await writeFile(at('src/app/favicon.ico'), Buffer.concat([head, ...pictures]));
