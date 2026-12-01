/**
 * Weapon names out of OCR words (build plan 12.9, "Name Matching").
 *
 * The input is words with their positions, not lines of text. A screen of tiles is a grid, and a
 * line of OCR text runs straight across it ("BOLTO BRATON LATO"), while a long name wraps onto a
 * second line inside its own tile ("BRATON" above "PRIME"). So words are grouped by position into
 * runs of text, a run continues into the one just below it in the same tile, and names are matched
 * longest first along that.
 *
 * Every rule leans the same way, because a wrong weapon can change a verdict: when a match could be
 * wrong, it becomes a pick the player makes, not a match the scanner makes.
 *
 *   exact   the words spell exactly one weapon's name, after the misread map
 *   pick    a typo away from a name, next to a word that would make a longer name ("BRATON" beside
 *           "PRIMF"), cut off ("BRATON..."), or a very short name read with low confidence
 *
 * Pure: no OCR library, no React, so it is tested against recorded OCR output.
 */

import { editDistance, normalise, typoBudget } from '../search/rank';

export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface OcrWord extends Box {
  readonly text: string;
  /** The OCR engine's confidence in the word, 0 to 100, when it gives one. */
  readonly confidence?: number;
  /** Which line the OCR engine put the word on, when it says. Words of one line stay together. */
  readonly line?: number;
}

export interface CatalogueEntry {
  readonly slug: string;
  readonly name: string;
}

export type PickReason = 'typo' | 'longer-name' | 'cut-off' | 'short' | 'faint' | 'same-reading';

export interface Detection {
  readonly kind: 'exact' | 'pick';
  /** Best first. One weapon for an exact match, up to three for a pick. */
  readonly candidates: readonly string[];
  readonly reason?: PickReason;
  /** The words read, as the OCR gave them. */
  readonly text: string;
  readonly box: Box;
  /** A rank read beside the name, when exactly one could be read. */
  readonly rank?: number;
  /** A "MAX" label beside the name. */
  readonly max?: boolean;
}

export interface MatchResult {
  readonly detections: readonly Detection[];
  /** Text that matched no weapon, for the review's "Ignored text". */
  readonly ignored: readonly string[];
}

export type Matcher = (words: readonly OcrWord[]) => MatchResult;

const MISREAD: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', l: 'i', '5': 's', '8': 'b' };

/**
 * OCR text and weapon names mapped the same way before comparing, spaces dropped:
 * "MKI-BRAT0N" and "Mk1-Braton" both become "mkibraton". No two weapon names share a key
 * (tests/ocr-match.test.ts holds that).
 */
export const nameKey = (text: string): string =>
  normalise(text)
    .replace(/rn/g, 'm')
    .replace(/[0158l]/g, (c) => MISREAD[c]!)
    .replace(/ /g, '');

/** Screen words that are never part of a weapon name. A test holds that no name uses one. */
export const STOPWORDS: ReadonlySet<string> = new Set([
  'sell', 'credits', 'platinum', 'search', 'all', 'equipped', 'owned', 'mastered', 'new',
  'inventory', 'weapons', 'weapon', 'primary', 'secondary', 'melee', 'arch', 'gun', 'sort', 'by',
  'filter', 'equipment', 'profile', 'back', 'esc', 'select', 'favorite', 'favorites', 'upgrade',
  'arsenal', 'mods', 'companion', 'mastery', 'level', 'xp', 'total', 'items', 'item', 'show', 'hide',
  'name', 'type', 'default', 'details', 'equip', 'confirm', 'cancel', 'buy', 'market', 'foundry',
  'progress', 'completed', 'rank', 'rk', 'lvl', 'price', 'slots', 'sellable', 'only', 'exit',
  'stats', 'syndicates', 'challenges', 'used', 'most', 'change', 'honoria', 'from', 'your',
  // The game's optional performance overlay, which sits over the bottom of every screen.
  'frame', 'rate', 'time', 'gpu', 'ram', 'vram', 'fps', 'ms', 'mb',
]);

/** Names shorter than this are easy to read out of noise, so they need a confident read. */
const SHORT_KEY = 4;
const SHORT_CONFIDENCE = 85;
/** Below this OCR confidence a word is as likely noise as a name: a pick, never exact. */
const FAINT_CONFIDENCE = 40;
/** Words under this share of the typical text height are slivers of art. */
const SLIVER = 0.4;
const MAX_WORDS = 4;
const MAX_CANDIDATES = 3;

interface Token {
  readonly key: string;
  readonly word: number;
  readonly box: Box;
  readonly cut: boolean;
  readonly confidence: number | undefined;
  readonly line: number | undefined;
  /**
   * Set for a bare number. Numbers are part of a few names (Ax-52, Vesper 77, Purgator 1), so they
   * stay in the text; one no name uses is a rank, when it is small enough to be one.
   */
  readonly number?: number;
}

interface Hint {
  readonly box: Box;
  readonly rank?: number;
  readonly max?: boolean;
}

interface Prepared {
  readonly entry: CatalogueEntry;
  readonly key: string;
}

const centreY = (box: Box) => (box.y0 + box.y1) / 2;
const height = (box: Box) => box.y1 - box.y0;
const width = (box: Box) => box.x1 - box.x0;

const union = (boxes: readonly Box[]): Box => ({
  x0: Math.min(...boxes.map((b) => b.x0)),
  y0: Math.min(...boxes.map((b) => b.y0)),
  x1: Math.max(...boxes.map((b) => b.x1)),
  y1: Math.max(...boxes.map((b) => b.y1)),
});

const overlapX = (a: Box, b: Box) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);

/** Whether every letter of `part` appears in `whole`, in order: "pe" in "prime". */
function inOrder(part: string, whole: string): boolean {
  let at = 0;
  for (const letter of part) {
    at = whole.indexOf(letter, at) + 1;
    if (at === 0) return false;
  }
  return true;
}

function median(values: readonly number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

const MAX_RANK = 40;

/** Split words into name tokens and rank hints, dropping screen words. */
function tokenise(words: readonly OcrWord[]): { tokens: Token[]; hints: Hint[] } {
  const tokens: Token[] = [];
  const hints: Hint[] = [];
  words.forEach((word, index) => {
    const raw = word.text.trim();
    // A rank in brackets, as the Inventory shows it, misread brackets included: "[30]", "[30",
    // "(30]", "30]", and "130]", where the opening bracket came out as a 1. Never part of a name,
    // so its key is one no name can contain.
    const bracketed = /^[[(|](\d{1,2})[\])|]?$|^(\d{1,2})[\])|]$|^1(\d{2})[\])]$/.exec(raw);
    if (bracketed) {
      const value = Number(bracketed[1] ?? bracketed[2] ?? bracketed[3]);
      if (value <= MAX_RANK) {
        tokens.push({ key: `#${value}`, word: index, box: word, cut: false, confidence: word.confidence, line: word.line, number: value });
      }
      return;
    }
    const parts = normalise(raw).split(' ').filter(Boolean);
    const cut = /(\.{2,}|…)$/.test(raw);
    parts.forEach((part, i) => {
      const short = /^r(\d{1,2})$/.exec(part);
      if (short) {
        if (Number(short[1]) <= MAX_RANK) hints.push({ box: word, rank: Number(short[1]) });
        return;
      }
      if (part === 'max') {
        hints.push({ box: word, max: true });
        return;
      }
      if (STOPWORDS.has(part)) return;
      tokens.push({
        key: nameKey(part),
        word: index,
        box: word,
        cut: cut && i === parts.length - 1,
        confidence: word.confidence,
        line: word.line,
        ...(/^\d+$/.test(part) ? { number: Number(part) } : {}),
      });
    });
  });
  return { tokens, hints };
}

/**
 * Runs of text: tokens on one row of text, split where the gap is wider than a word space.
 *
 * Rows come from the OCR engine's own lines when it gives them: on a real screen the art behind a
 * name stretches word boxes, so "Boltor" and "Prime" of one name can sit 20 pixels apart by their
 * boxes. Words without a line number are grouped by height instead.
 */
function runs(tokens: readonly Token[], lineHeight: number): Token[][] {
  const lines = new Map<number, Token[]>();
  const loose: Token[] = [];
  for (const token of tokens) {
    if (token.line === undefined) loose.push(token);
    else {
      const list = lines.get(token.line);
      if (list) list.push(token);
      else lines.set(token.line, [token]);
    }
  }
  const rows: Token[][] = [...lines.values()];
  const byHeight: { y: number; tokens: Token[] }[] = [];
  for (const token of loose.sort((a, b) => centreY(a.box) - centreY(b.box))) {
    const row = byHeight.at(-1);
    if (row && Math.abs(centreY(token.box) - row.y) <= lineHeight * 0.5) {
      row.tokens.push(token);
      row.y = row.tokens.reduce((sum, t) => sum + centreY(t.box), 0) / row.tokens.length;
    } else {
      byHeight.push({ y: centreY(token.box), tokens: [token] });
    }
  }
  rows.push(...byHeight.map((row) => row.tokens));

  // A gap wider than a word space ends a run. Measured against the typical text height, not the
  // words' own boxes, which art can stretch to twice the height of the letters. Wide enough to
  // bridge an "&" the OCR did not read ("SUN & MOON"); two tiles' names that end up in one run
  // still come apart, since every name is matched on its own.
  const limit = lineHeight * 2;
  const result: Token[][] = [];
  for (const row of rows) {
    // Words split into several tokens share a box; the word index keeps their order.
    const ordered = [...row].sort((a, b) => a.box.x0 - b.box.x0 || a.word - b.word);
    let current: Token[] = [];
    for (const token of ordered) {
      const previous = current.at(-1);
      if (previous && token.box.x0 - previous.box.x1 > limit) {
        result.push(current);
        current = [];
      }
      current.push(token);
    }
    if (current.length) result.push(current);
  }
  return result;
}

/** Chains of runs: a run continues into the one directly below it in the same tile. */
function chains(segments: readonly Token[][], lineHeight: number): Token[][] {
  const boxes = segments.map((segment) => union(segment.map((t) => t.box)));
  const order = segments.map((_, i) => i).sort((a, b) => boxes[a]!.y0 - boxes[b]!.y0);
  const below = new Map<number, number>();
  const claimed = new Set<number>();
  for (const i of order) {
    const top = boxes[i]!;
    let best: { j: number; gap: number } | null = null;
    for (const j of order) {
      if (j === i || claimed.has(j)) continue;
      const under = boxes[j]!;
      const gap = under.y0 - top.y1;
      if (under.y0 <= centreY(top) || gap > lineHeight * 0.9) continue;
      if (overlapX(top, under) < Math.min(width(top), width(under)) * 0.3) continue;
      if (!best || gap < best.gap) best = { j, gap };
    }
    if (best) {
      below.set(i, best.j);
      claimed.add(best.j);
    }
  }
  const result: Token[][] = [];
  for (const i of order) {
    if (claimed.has(i)) continue;
    const chain: Token[] = [...segments[i]!];
    let next = below.get(i);
    for (let depth = 1; next !== undefined && depth < 3; depth++) {
      chain.push(...segments[next]!);
      next = below.get(next);
    }
    result.push(chain);
  }
  return result;
}

export function createMatcher(catalogue: readonly CatalogueEntry[]): Matcher {
  const prepared: Prepared[] = catalogue.map((entry) => ({ entry, key: nameKey(entry.name) }));
  const byKey = new Map<string, Prepared[]>();
  for (const item of prepared) {
    const list = byKey.get(item.key);
    if (list) list.push(item);
    else byKey.set(item.key, [item]);
  }

  /** Weapons within the typo budget of a key, nearest first, then shortest name. */
  const near = (key: string): { item: Prepared; distance: number }[] => {
    const budget = typoBudget(key.length);
    if (budget === 0) return [];
    const found: { item: Prepared; distance: number }[] = [];
    for (const item of prepared) {
      if (Math.abs(item.key.length - key.length) > budget) continue;
      const distance = editDistance(key, item.key, budget);
      if (distance <= budget) found.push({ item, distance });
    }
    return found.sort((a, b) => a.distance - b.distance || a.item.key.length - b.item.key.length);
  };

  // Words that only ever form part of a name, never a whole one: Prime, Vandal, Kuva, Dual, Mk1...
  const wordCount = new Map<string, number>();
  for (const { entry } of prepared) {
    for (const word of new Set(normalise(entry.name).split(' ').map(nameKey))) {
      wordCount.set(word, (wordCount.get(word) ?? 0) + 1);
    }
  }
  const commonParts = [...wordCount].filter(([word, count]) => count >= 3 && !byKey.has(word)).map(([word]) => word);
  const partWords = {
    has: (key: string) =>
      commonParts.includes(key) || (key.length >= 5 && commonParts.some((word) => word.length >= 5 && editDistance(key, word, 1) <= 1)),
  };

  return (words) => {
    const read = tokenise(words);
    const lineHeight = median(read.tokens.map((t) => height(t.box)), 20);
    // Slivers far shorter than the text are art, not letters ("SEER", two pixels tall).
    const solid = (box: Box) => height(box) >= lineHeight * SLIVER;
    const tokens = read.tokens.filter((t) => solid(t.box));
    const hints = read.hints.filter((h) => solid(h.box));
    const detections: Detection[] = [];
    /** Ranks read straight after a name in its own run, by detection index. */
    const direct = new Map<number, number[]>();
    const ignored: string[] = [];
    const textOf = (used: readonly Token[]) =>
      [...new Set(used.map((t) => t.word))].map((i) => words[i]!.text.trim()).join(' ');

    for (const sequence of chains(runs(tokens, lineHeight), lineHeight)) {
      const used = new Array<boolean>(sequence.length).fill(false);
      const take = (from: number, to: number) => {
        for (let k = from; k < to; k++) used[k] = true;
      };
      const free = (k: number) => k >= 0 && k < sequence.length && !used[k];
      /** Which detection each token went to, by index into `detections`; -1 for none. */
      const owner = new Array<number>(sequence.length).fill(-1);
      const keyOf = (from: number, length: number) =>
        sequence.slice(from, from + length).map((t) => t.key).join('');
      // A window of numbers alone is never a name: "80/151" would read as Bo through the misread map.
      const lettered = (from: number, length: number) =>
        sequence.slice(from, from + length).some((t) => t.number === undefined);

      // 1. Exact names anywhere in the run, longest first, left to right, so a scrap of art read
      //    in front of a name ("Ap Kuva Hek") does not hide it.
      const exacts: { start: number; length: number; items: Prepared[] }[] = [];
      for (let i = 0; i < sequence.length; i++) {
        for (let length = Math.min(MAX_WORDS, sequence.length - i); length >= 1; length--) {
          if (!lettered(i, length)) continue;
          const items = byKey.get(keyOf(i, length));
          if (!items) continue;
          exacts.push({ start: i, length, items });
          take(i, i + length);
          i += length - 1;
          break;
        }
      }

      // 2. Judge each exact name by what stands beside it.
      for (const { start, length, items } of exacts) {
        const window = sequence.slice(start, start + length);
        const key = items[0]!.key;
        const own = items[0]!.entry.slug;
        const extra: Token[] = [];

        // An unexplained word beside a name that has longer versions in that direction: on real
        // screens a misread "Prime" turns up as "Phme", "pe" or "dL.", and the name alone would
        // be the wrong weapon. Numbers beside a name are ranks, which explain themselves.
        const longer: { item: Prepared; distance: number }[] = [];
        for (const k of [start - 1, start + length]) {
          if (!free(k) || sequence[k]!.number !== undefined) continue;
          const neighbour = sequence[k]!.key;
          const before = k < start;
          const versions = prepared.filter(
            (item) => item.key !== key && (before ? item.key.endsWith(key) : item.key.startsWith(key))
          );
          if (versions.length === 0) continue;
          const ranked = versions
            .map((item) => {
              const rest = before ? item.key.slice(0, -key.length) : item.key.slice(key.length);
              const budget = rest.length >= 4 ? 2 : rest.length >= 2 ? 1 : 0;
              // The word reads as the rest of this name: cut short ("PRI"), a few letters out
              // ("Phme"), or its letters in order with some lost ("pe" for "prime").
              const partial =
                neighbour.length >= 2 &&
                ((before ? rest.endsWith(neighbour) : rest.startsWith(neighbour)) ||
                  (neighbour[0] === rest[0] && inOrder(neighbour, rest)));
              const distance = partial ? 0 : editDistance(neighbour, rest, budget + 1);
              // Versions the word reads as come first; the rest after the name itself.
              return { item, distance: distance <= budget ? distance : 10 + rest.length };
            })
            .sort((a, b) => a.distance - b.distance);
          longer.push(...ranked);
          extra.push(sequence[k]!);
          used[k] = true;
        }

        let detection: Omit<Detection, 'text' | 'box'>;
        if (items.length > 1) {
          detection = { kind: 'pick', reason: 'same-reading', candidates: items.map((p) => p.entry.slug) };
        } else if (longer.length) {
          // Versions the stray word reads as, then the name as read, then any other versions.
          const sorted = [...longer].sort((a, b) => a.distance - b.distance);
          const close = sorted.filter((l) => l.distance < 10).map((l) => l.item.entry.slug);
          const far = sorted.filter((l) => l.distance >= 10).map((l) => l.item.entry.slug);
          detection = {
            kind: 'pick',
            reason: 'longer-name',
            candidates: [...new Set([...close, own, ...far])].slice(0, MAX_CANDIDATES),
          };
        } else if (window.at(-1)!.cut) {
          const starts = prepared
            .filter((item) => item.key.startsWith(key))
            .sort((a, b) => a.key.length - b.key.length)
            .map((item) => item.entry.slug);
          detection = { kind: 'pick', reason: 'cut-off', candidates: starts.slice(0, MAX_CANDIDATES) };
        } else if (
          key.length < SHORT_KEY &&
          window.some((t) => t.confidence === undefined || t.confidence < SHORT_CONFIDENCE)
        ) {
          detection = { kind: 'pick', reason: 'short', candidates: [own] };
        } else if (window.some((t) => t.confidence !== undefined && t.confidence < FAINT_CONFIDENCE)) {
          detection = { kind: 'pick', reason: 'faint', candidates: [own] };
        } else {
          detection = { kind: 'exact', candidates: [own] };
        }
        const all = [...window, ...extra];
        for (let k = start; k < start + length; k++) owner[k] = detections.length;
        for (const token of extra) owner[sequence.indexOf(token)] = detections.length;
        detections.push({ ...detection, text: textOf(all), box: union(all.map((t) => t.box)) });
      }

      // 3. A typo away, in what is left, longest first. A lone word that only ever forms part of a
      //    name ("Prime", "Dual") is not offered as the weapon it happens to look like ("Pride").
      for (let i = 0; i < sequence.length; i++) {
        if (used[i]) continue;
        let longest = 0;
        while (longest < MAX_WORDS && free(i + longest)) longest++;
        for (let length = longest; length >= 1; length--) {
          const window = sequence.slice(i, i + length);
          const key = keyOf(i, length);
          if (!lettered(i, length) || (length === 1 && partWords.has(key))) continue;
          const found = near(key);
          if (found.length === 0) continue;
          take(i, i + length);
          for (let k = i; k < i + length; k++) owner[k] = detections.length;
          detections.push({
            kind: 'pick',
            reason: 'typo',
            candidates: [...new Set(found.map((f) => f.item.entry.slug))].slice(0, MAX_CANDIDATES),
            text: textOf(window),
            box: union(window.map((t) => t.box)),
          });
          i += length - 1;
          break;
        }
      }

      // Numbers no name took are ranks, or noise such as a credit balance; neither is ignored text.
      // One straight after a name in the same run is that name's rank ("Boltor Prime [30]", or
      // "KUVA AYANGA" over "RANK 32"); any other goes to the nearest name by position, below.
      sequence.forEach((token, k) => {
        if (used[k] || token.number === undefined || token.number > MAX_RANK) return;
        const named = k > 0 ? owner[k - 1]! : -1;
        if (named >= 0) {
          direct.set(named, [...(direct.get(named) ?? []), token.number]);
          // A second number straight after goes to the same name, which then has no single rank.
          owner[k] = named;
        } else hints.push({ box: token.box, rank: token.number });
      });
      const left = sequence.filter((t, k) => !used[k] && t.number === undefined);
      if (left.length) ignored.push(textOf(left));
    }

    // Rank hints go to the nearest name in the same tile: below or above it, or just beside it.
    const ranks = detections.map((_, index) => new Set<number>(direct.get(index) ?? []));
    const maxed = detections.map(() => false);
    for (const hint of hints) {
      let nearest = -1;
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (let index = 0; index < detections.length; index++) {
        // A rank read on the name's own line beats a number nearby, which may be a scrap of art.
        if (direct.has(index)) continue;
        const box = detections[index]!.box;
        const vertical = Math.max(0, hint.box.y0 - box.y1, box.y0 - hint.box.y1);
        const horizontal = Math.max(0, hint.box.x0 - box.x1, box.x0 - hint.box.x1);
        const stacked = overlapX(hint.box, box) > 0 && vertical <= lineHeight * 2.5;
        const beside =
          Math.abs(centreY(hint.box) - centreY(box)) <= lineHeight * 0.5 && horizontal <= lineHeight * 3;
        if (!stacked && !beside) continue;
        if (vertical + horizontal < nearestDistance) {
          nearest = index;
          nearestDistance = vertical + horizontal;
        }
      }
      if (nearest < 0) continue;
      if (hint.rank !== undefined) ranks[nearest]!.add(hint.rank);
      if (hint.max) maxed[nearest] = true;
    }

    return {
      detections: detections.map((detection, index) => ({
        ...detection,
        // Two different numbers by one name could be anything; trust a rank only when it is alone.
        ...(ranks[index]!.size === 1 ? { rank: [...ranks[index]!][0]! } : {}),
        ...(maxed[index] ? { max: true } : {}),
      })),
      ignored,
    };
  };
}
