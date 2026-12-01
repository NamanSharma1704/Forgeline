/**
 * Draw a synthetic Inventory screen for the scanner's scoring harness (npm run ocr:eval).
 *
 * Not a game screenshot and not game art: dark tiles with a rough shape where the picture would be,
 * uppercase names under them (some wrapped onto two lines, one duplicated), a few ranks, and screen
 * text such as a credit balance. It proves the whole pipeline runs, from image to OCR to matching,
 * and gives CI recorded OCR output to hold the matcher to. It says nothing about accuracy on real
 * screens; only real screenshots can (build plan 12.9, "Verification").
 *
 * Writes tests/fixtures/ocr/synthetic-inventory.png (gitignored) and its expected list.
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'tests', 'fixtures', 'ocr');

/** Each tile: its name lines, an optional rank line, and the weapon it is. */
const TILES = [
  [['BOLTO'], 'RANK 30', 'bolto'],
  [['BOLTO'], null, 'bolto'],
  [['LATO'], null, 'lato'],
  [['AKBOLTO'], 'RANK 12', 'akbolto'],
  [['BRATON', 'PRIME'], null, 'braton-prime'],
  [['MK1-BRATON'], null, 'mk1-braton'],
  [['DUAL', 'SKANA'], null, 'dual-skana'],
  [['KUVA', 'BRAMMA'], 'RANK 40', 'kuva-bramma'],
  [['HYSTRIX'], null, 'hystrix'],
  [['VIPER'], null, 'viper'],
  [['AX-52'], null, 'ax-52'],
  [['SKANA'], null, 'skana'],
  [['LEX'], null, 'lex'],
  [['LEX PRIME'], null, 'lex-prime'],
  [['DARK', 'SPLIT-SWORD'], null, 'dark-split-sword'],
  [['BRATON'], null, 'braton'],
  [['TWIN VIPERS'], null, 'twin-vipers'],
  [['PARIS PRIME'], 'RANK 30', 'paris-prime'],
];

const WIDTH = 1920;
const HEIGHT = 1080;
const COLUMNS = 6;
const TILE_W = 270;
const TILE_H = 250;
const LEFT = 90;
const TOP = 150;

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const tiles = TILES.map(([lines, rank], i) => {
  const x = LEFT + (i % COLUMNS) * (TILE_W + 20);
  const y = TOP + Math.floor(i / COLUMNS) * (TILE_H + 22);
  const cx = x + TILE_W / 2;
  // A rough weapon-ish shape where the picture would be, so the OCR has art to ignore.
  const art = `<path d="M${x + 40} ${y + 110} L${x + 200} ${y + 70} L${x + 230} ${y + 80} L${x + 90} ${y + 130} Z" fill="#3a4250"/>
    <circle cx="${x + 70}" cy="${y + 60}" r="18" fill="#2c3340"/>`;
  const names = lines
    .map(
      (line, l) =>
        `<text x="${cx}" y="${y + 172 + l * 28}" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="22" fill="#e6c88a">${escape(line)}</text>`
    )
    .join('');
  const rankLine = rank
    ? `<text x="${cx}" y="${y + 172 + lines.length * 28}" text-anchor="middle" font-family="Arial" font-size="16" fill="#94a0b2">${rank}</text>`
    : '';
  return `<rect x="${x}" y="${y}" width="${TILE_W}" height="${TILE_H}" fill="#161a22" stroke="#2a313d"/>${art}${names}${rankLine}`;
}).join('\n');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#090b0e"/>
  <text x="90" y="80" font-family="Arial" font-weight="bold" font-size="30" fill="#eceff4">INVENTORY</text>
  <text x="330" y="80" font-family="Arial" font-size="22" fill="#94a0b2">WEAPONS</text>
  <text x="1420" y="80" font-family="Arial" font-size="20" fill="#e6c88a">CREDITS 1,234,567</text>
  <text x="1690" y="80" font-family="Arial" font-size="20" fill="#4dd4e8">PLATINUM 50</text>
  ${tiles}
  <text x="90" y="1050" font-family="Arial" font-size="18" fill="#94a0b2">SELL   SORT BY NAME   ESC BACK</text>
</svg>`;

fs.mkdirSync(OUT, { recursive: true });
await sharp(Buffer.from(svg)).png().toFile(path.join(OUT, 'synthetic-inventory.png'));

const weapons = {};
for (const [, , slug] of TILES) weapons[slug] = (weapons[slug] ?? 0) + 1;
fs.writeFileSync(
  path.join(OUT, 'synthetic-inventory.expected.json'),
  `${JSON.stringify(
    {
      source: 'inventory',
      weapons,
      note: 'Synthetic: drawn by scripts/make-synthetic-screen.mjs, not a game screenshot. It proves the pipeline runs end to end, not accuracy on real screens.',
    },
    null,
    2
  )}\n`
);
console.log(`make-synthetic-screen: ${TILES.length} tiles, ${Object.keys(weapons).length} weapons.`);
