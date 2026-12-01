/**
 * Tesseract's nested output (blocks, paragraphs, lines, words) flattened to the words the matcher
 * reads. Shared by the browser recogniser and the Node scoring script. Typed structurally, so this
 * module does not import the OCR library.
 *
 * Each word keeps the number of the line Tesseract put it on. On real screens the art behind a
 * name stretches word boxes up and down, so two words of one name can sit 20 pixels apart by their
 * boxes; Tesseract's own line grouping is the steadier signal.
 */

import type { OcrWord } from './match';

interface TesseractWord {
  readonly text: string;
  readonly confidence: number;
  readonly bbox: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
}

interface TesseractBlock {
  readonly paragraphs: readonly { readonly lines: readonly { readonly words: readonly TesseractWord[] }[] }[];
}

export function wordsFromBlocks(blocks: readonly TesseractBlock[] | null | undefined): OcrWord[] {
  const words: OcrWord[] = [];
  let line = 0;
  for (const block of blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const { words: lineWords } of paragraph.lines) {
        line++;
        for (const word of lineWords) {
          if (!word.text.trim()) continue;
          words.push({
            text: word.text,
            x0: word.bbox.x0,
            y0: word.bbox.y0,
            x1: word.bbox.x1,
            y1: word.bbox.y1,
            confidence: Math.round(word.confidence),
            line,
          });
        }
      }
    }
  }
  return words;
}
