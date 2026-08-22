import { ImageResponse } from 'next/og';
import { ReactElement } from 'react';
import ReviewOgCard from '@/components/share/ReviewOgCard';
import { OG_CARD_SIZE, OG_CONTENT_TYPE, ReviewOgCardProps } from '@/lib/og/cardData';
import { OgFont } from '@/lib/og/fonts';

/**
 * Guaranteed-ASCII fallback card props, used only when rendering the real
 * card throws. The text here must never contain a non-ASCII glyph — that
 * could itself be missing from the bundled fonts and send Satori down the
 * same network-fetching path we're trying to avoid.
 */
const RENDER_ERROR_PROPS: ReviewOgCardProps = {
  title: 'Preview unavailable',
  authors: '',
  coverDataUrl: null,
  stars: 0,
  average: null,
  facets: [],
  footer: null,
  hasRating: false,
};

/**
 * A 1x1 transparent PNG, used as an absolute last resort if even the ASCII
 * fallback card fails to render (e.g. corrupt font data). Guarantees the
 * route always returns a valid image/png body instead of throwing.
 */
const BLANK_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

/**
 * `ImageResponse` sets its own `Cache-Control` (a 1-year immutable default)
 * which is lost once a route returns a plain `Response`, so this rebuilds an
 * explicit one consistent with the route's own `export const revalidate`.
 */
function ogHeaders(revalidateSeconds: number): HeadersInit {
  return {
    'Content-Type': OG_CONTENT_TYPE,
    'Cache-Control': `public, max-age=${revalidateSeconds}, must-revalidate`,
  };
}

/**
 * Render a card to a PNG `Response`, resolving `ImageResponse` to bytes
 * inside a try/catch rather than returning it directly.
 *
 * `ImageResponse` streams its output, so an error thrown mid-render (e.g. a
 * failed network fetch for a glyph missing from our bundled fonts) escapes
 * the route entirely and the crawler sees a broken stream instead of a card.
 * Awaiting `.arrayBuffer()` here surfaces that error synchronously so it can
 * be caught and turned into a fallback card instead.
 */
export async function renderOgResponse(
  element: ReactElement,
  fonts: OgFont[],
  revalidateSeconds: number
): Promise<Response> {
  const headers = ogHeaders(revalidateSeconds);

  try {
    const response = new ImageResponse(element, { ...OG_CARD_SIZE, fonts });
    const buffer = await response.arrayBuffer();
    return new Response(buffer, { headers });
  } catch (error) {
    console.error('opengraph-image: render failed, falling back to ASCII-only card', error);

    try {
      const fallback = new ImageResponse(<ReviewOgCard {...RENDER_ERROR_PROPS} />, {
        ...OG_CARD_SIZE,
        fonts,
      });
      const buffer = await fallback.arrayBuffer();
      return new Response(buffer, { headers });
    } catch (fallbackError) {
      console.error('opengraph-image: fallback card also failed to render', fallbackError);
      return new Response(BLANK_PNG, { headers });
    }
  }
}

/**
 * A module-level cache slot for a rendered not-found/error card. Create one
 * per route with `createOgResponseCache()` and reuse it across requests to
 * that route's lambda instance.
 */
export interface OgResponseCache {
  bytes: ArrayBuffer | null;
}

export function createOgResponseCache(): OgResponseCache {
  return { bytes: null };
}

/**
 * Like `renderOgResponse`, but caches the rendered bytes in `cache` after the
 * first successful render and re-serves them on subsequent calls without
 * touching Satori again.
 *
 * Intended for "not found" cards: unauthenticated requests to a bogus token
 * or id would otherwise pay for a fresh Satori render (and, for the share
 * route, a DB query) on every single miss, including repeated misses on the
 * same garbage input. Caching by lambda instance means the identical
 * not-found PNG bytes are re-served instead of regenerated.
 */
export async function renderCachedOgResponse(
  cache: OgResponseCache,
  element: ReactElement,
  fonts: OgFont[],
  revalidateSeconds: number
): Promise<Response> {
  if (cache.bytes) {
    return new Response(cache.bytes, { headers: ogHeaders(revalidateSeconds) });
  }

  const response = await renderOgResponse(element, fonts, revalidateSeconds);
  cache.bytes = await response.arrayBuffer();
  return new Response(cache.bytes, { headers: ogHeaders(revalidateSeconds) });
}
