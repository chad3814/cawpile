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
 * Load the Geist and Noto Sans weights used by the OG card.
 *
 * Satori has no system fonts, so every weight the card renders must be passed
 * to ImageResponse explicitly. Fonts are read from disk with an absolute path
 * built from `process.cwd()` rather than `fetch(new URL(..., import.meta.url))`,
 * since that form resolves to a `file:` URL that only works once a bundler
 * rewrites it into an asset URL — it can't be exercised outside Next's build.
 * `outputFileTracingIncludes` in next.config.ts ensures these files are
 * bundled into the deployed route.
 *
 * Noto Sans is included as a fallback family alongside Geist. Satori falls
 * back across the supplied fonts on a per-glyph basis, so Geist (which fully
 * covers Latin/Latin-1/Cyrillic) still wins for the common case, while Noto
 * Sans fills gaps like Greek, Latin Extended-B, and extended Cyrillic. This
 * keeps @vercel/og's default asset loader from making a live network call
 * (Google Fonts / Twemoji) to cover a missing glyph during render — see
 * `src/lib/og/fonts/README.md` for how these files were obtained.
 */
export async function loadOgFonts(): Promise<OgFont[]> {
  if (cachedFonts) return cachedFonts;

  const [geistRegular, geistBold, notoRegular, notoBold] = await Promise.all([
    fs.readFile(path.join(FONTS_DIR, 'Geist-Regular.ttf')),
    fs.readFile(path.join(FONTS_DIR, 'Geist-Bold.ttf')),
    fs.readFile(path.join(FONTS_DIR, 'NotoSans-Regular.ttf')),
    fs.readFile(path.join(FONTS_DIR, 'NotoSans-Bold.ttf')),
  ]);

  cachedFonts = [
    { name: 'Geist', data: geistRegular, weight: 400, style: 'normal' },
    { name: 'Geist', data: geistBold, weight: 700, style: 'normal' },
    { name: 'Noto Sans', data: notoRegular, weight: 400, style: 'normal' },
    { name: 'Noto Sans', data: notoBold, weight: 700, style: 'normal' },
  ];

  return cachedFonts;
}
