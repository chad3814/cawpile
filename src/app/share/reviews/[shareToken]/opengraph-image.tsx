import prisma from '@/lib/prisma';
import ReviewOgCard from '@/components/share/ReviewOgCard';
import {
  OG_CARD_SIZE,
  OG_CONTENT_TYPE,
  ReviewOgCardProps,
  buildReviewCardProps,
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

export const alt = 'CAWPILE review';
export const size = OG_CARD_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const revalidate = 3600;

const NOT_FOUND_PROPS: ReviewOgCardProps = {
  title: 'Review not found',
  authors: 'This share link may have expired',
  coverDataUrl: null,
  stars: 0,
  average: null,
  facets: [],
  footer: null,
  hasRating: false,
};

/**
 * Share tokens are always `nanoid(21)` — alphabet `A-Za-z0-9_-`, fixed
 * length 21 — as generated in `src/app/api/user/books/[id]/share/route.ts`.
 * Every `SharedReview` row has been created with this exact shape since the
 * feature launched, so asserting it here is safe: it rejects obviously bogus
 * tokens (wrong length, path segments, SQL, etc.) before they reach the
 * database, with zero risk of 404ing a real token.
 */
const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{21}$/;

const notFoundCache = createOgResponseCache();

type SharedReviewForCard = NonNullable<
  Awaited<ReturnType<typeof findSharedReview>>
>;

function findSharedReview(shareToken: string) {
  return prisma.sharedReview.findUnique({
    where: { shareToken },
    select: {
      user: { select: { username: true, name: true } },
      userBook: {
        select: {
          preferredCoverProvider: true,
          cawpileRating: {
            select: {
              average: true,
              characters: true,
              atmosphere: true,
              writing: true,
              plot: true,
              intrigue: true,
              logic: true,
              enjoyment: true,
            },
          },
          edition: {
            select: {
              title: true,
              defaultCoverProvider: true,
              customCoverUrl: true,
              hardcoverBook: { select: { imageUrl: true } },
              googleBook: { select: { imageUrl: true } },
              ibdbBook: { select: { imageUrl: true } },
              amazonBook: { select: { imageUrl: true } },
              book: { select: { title: true, authors: true, bookType: true } },
            },
          },
        },
      },
    },
  });
}

/**
 * Look up the shared review, distinguishing "not found" (null) from "the
 * query threw". A thrown error here (dropped connection, pool exhaustion,
 * DB unreachable) must not escape the route — that would surface as a 500
 * to the crawler and produce no unfurl at all, which is the exact failure
 * this feature exists to prevent. Both outcomes render the same fallback
 * card, but the distinction is preserved in the return value and the
 * error case is logged so a real outage is diagnosable.
 */
async function loadSharedReview(
  shareToken: string
): Promise<{ status: 'found'; sharedReview: SharedReviewForCard } | { status: 'not-found' } | { status: 'error' }> {
  try {
    const sharedReview = await findSharedReview(shareToken);
    return sharedReview ? { status: 'found', sharedReview } : { status: 'not-found' };
  } catch (error) {
    console.error('opengraph-image: failed to load shared review', shareToken, error);
    return { status: 'error' };
  }
}

export default async function Image({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = await params;

  // loadOgFonts() is intentionally left unguarded: a missing vendored font is
  // a deploy-time defect and should fail loudly rather than be swallowed.
  const fonts = await loadOgFonts();

  if (!SHARE_TOKEN_PATTERN.test(shareToken)) {
    return renderCachedOgResponse(notFoundCache, <ReviewOgCard {...NOT_FOUND_PROPS} />, fonts, revalidate);
  }

  const result = await loadSharedReview(shareToken);

  if (result.status !== 'found') {
    return renderCachedOgResponse(notFoundCache, <ReviewOgCard {...NOT_FOUND_PROPS} />, fonts, revalidate);
  }

  const { edition, cawpileRating, preferredCoverProvider } = result.sharedReview.userBook;
  const coverDataUrl = await fetchCoverAsDataUrl(
    getCoverImageUrl(edition, preferredCoverProvider)
  );

  const props = buildReviewCardProps({
    title: edition.title || edition.book.title,
    authors: edition.book.authors,
    bookType: (edition.book.bookType || 'FICTION') as BookType,
    rating: cawpileRating,
    user: result.sharedReview.user,
    coverDataUrl,
  });

  return renderOgResponse(<ReviewOgCard {...props} />, fonts, revalidate);
}
