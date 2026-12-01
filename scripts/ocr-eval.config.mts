import path from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * Runs scripts/ocr-eval.ts, the scanner's scoring harness (npm run ocr:eval). It goes through
 * Vitest so it can import the TypeScript modules the scanner itself uses. Kept apart from the test
 * suite because it runs real OCR, which is slow, over screenshots that stay out of git.
 */
export default defineConfig({
  root: path.resolve(import.meta.dirname, '..'),
  test: {
    environment: 'node',
    include: ['scripts/ocr-eval.ts'],
    testTimeout: 15 * 60 * 1000,
    // The score table is the point of the run, so print it even when the bar is met.
    reporters: ['verbose'],
  },
});
