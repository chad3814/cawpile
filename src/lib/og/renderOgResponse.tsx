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
 * Render a card to a PNG `Response`, resolving `ImageResponse` to bytes
 * inside a try/catch rather than returning it directly.
 *
 * `ImageResponse` streams its output, so an error thrown mid-render (e.g. a
 * failed network fetch for a glyph missing from our bundled fonts) escapes
 * the route entirely and the crawler sees a broken stream instead of a card.
 * Awaiting `.arrayBuffer()` here surfaces that error synchronously so it can
 * be caught and turned into a fallback card instead.
 *
 * `ImageResponse` also sets its own `Cache-Control` (a 1-year immutable
 * default) which is lost once we return a plain `Response`, so callers pass
 * an explicit `revalidateSeconds` consistent with the route's own
 * `export const revalidate` to replace it.
 */
export async function renderOgResponse(
  element: ReactElement,
  fonts: OgFont[],
  revalidateSeconds: number
): Promise<Response> {
  const headers = {
    'Content-Type': OG_CONTENT_TYPE,
    'Cache-Control': `public, max-age=${revalidateSeconds}, must-revalidate`,
  };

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
