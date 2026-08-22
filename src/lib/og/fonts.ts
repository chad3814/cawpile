import { promises as fs } from 'fs';
import path from 'path';

export interface OgFont {
  name: string;
  data: Buffer | ArrayBuffer;
  weight: 400 | 700;
  style: 'normal';
}

let cachedFonts: OgFont[] | null = null;

const FONTS_DIR = path.join(process.cwd(), 'src/lib/og/fonts');

/**
 * Load the Geist weights used by the OG card.
 *
 * Satori has no system fonts, so every weight the card renders must be passed
 * to ImageResponse explicitly. Fonts are read from disk with an absolute path
 * built from `process.cwd()` rather than `fetch(new URL(..., import.meta.url))`,
 * since that form resolves to a `file:` URL that only works once a bundler
 * rewrites it into an asset URL — it can't be exercised outside Next's build.
 * `outputFileTracingIncludes` in next.config.ts ensures these files are
 * bundled into the deployed route.
 */
export async function loadOgFonts(): Promise<OgFont[]> {
  if (cachedFonts) return cachedFonts;

  const [regular, bold] = await Promise.all([
    fs.readFile(path.join(FONTS_DIR, 'Geist-Regular.ttf')),
    fs.readFile(path.join(FONTS_DIR, 'Geist-Bold.ttf')),
  ]);

  cachedFonts = [
    { name: 'Geist', data: regular, weight: 400, style: 'normal' },
    { name: 'Geist', data: bold, weight: 700, style: 'normal' },
  ];

  return cachedFonts;
}
