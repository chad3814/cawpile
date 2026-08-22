import { getBookCardData } from '@/lib/db/getBookPageData';
import { BookCardData } from '@/types/book-page';
import ReviewOgCard from '@/components/share/ReviewOgCard';
import {
  OG_CARD_SIZE,
  OG_CONTENT_TYPE,
  ReviewOgCardProps,
  buildBookCardProps,
} from '@/lib/og/cardData';
import { fetchCoverAsDataUrl } from '@/lib/og/fetchCover';
import { loadOgFonts } from '@/lib/og/fonts';
import {
  createOgResponseCache,
  renderCachedOgResponse,
  renderOgResponse,
} from '@/lib/og/renderOgResponse';
import { getCoverImageUrl } from '@/lib/utils/getCoverImageUrl';
import { BookType } from '@/types/cawpile';

export const alt = 'CAWPILE ratings';
export const size = OG_CARD_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const revalidate = 60;

const NOT_FOUND_PROPS: ReviewOgCardProps = {
  title: 'Book not found',
  authors: '',
  coverDataUrl: null,
  stars: 0,
  average: null,
  facets: [],
  footer: null,
  hasRating: false,
};

const notFoundCache = createOgResponseCache();

/**
 * Look up the book page data, distinguishing "not found" (null) from "the
 * query threw". A thrown error here (dropped connection, pool exhaustion,
 * DB unreachable) must not escape the route — that would surface as a 500
 * to the crawler and produce no unfurl at all, which is the exact failure
 * this feature exists to prevent. Both outcomes render the same fallback
 * card, but the distinction is preserved in the return value and the
 * error case is logged so a real outage is diagnosable.
 */
async function loadBookPageData(
  bookId: string
): Promise<{ status: 'found'; data: BookCardData } | { status: 'not-found' } | { status: 'error' }> {
  try {
    const data = await getBookCardData(bookId);
    return data ? { status: 'found', data } : { status: 'not-found' };
  } catch (error) {
    console.error('opengraph-image: failed to load book page data', bookId, error);
    return { status: 'error' };
  }
}

export default async function Image({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = await params;

  const result = await loadBookPageData(bookId);

  // loadOgFonts() is intentionally left unguarded: a missing vendored font is
  // a deploy-time defect and should fail loudly rather than be swallowed.
  const fonts = await loadOgFonts();

  if (result.status !== 'found') {
    return renderCachedOgResponse(notFoundCache, <ReviewOgCard {...NOT_FOUND_PROPS} />, fonts, revalidate);
  }

  const { data } = result;
  const coverDataUrl = await fetchCoverAsDataUrl(getCoverImageUrl(data.edition));

  const props = buildBookCardProps({
    title: data.book.title,
    authors: data.book.authors,
    bookType: (data.book.bookType || 'FICTION') as BookType,
    aggregatedRating: data.aggregatedRating,
    totalRatingCount: data.totalRatingCount,
    coverDataUrl,
  });

  return renderOgResponse(<ReviewOgCard {...props} />, fonts, revalidate);
}
