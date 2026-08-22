import { ImageResponse } from 'next/og';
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
  facets: [],
  footer: null,
  hasRating: false,
};

export default async function Image({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = await params;

  const sharedReview = await prisma.sharedReview.findUnique({
    where: { shareToken },
    select: {
      user: { select: { username: true, name: true } },
      userBook: {
        select: {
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
              authors: true,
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

  const fonts = await loadOgFonts();

  if (!sharedReview) {
    return new ImageResponse(<ReviewOgCard {...NOT_FOUND_PROPS} />, { ...size, fonts });
  }

  const { edition, cawpileRating } = sharedReview.userBook;
  const coverDataUrl = await fetchCoverAsDataUrl(getCoverImageUrl(edition));

  const props = buildReviewCardProps({
    title: edition.title || edition.book.title,
    authors: edition.authors.length > 0 ? edition.authors : edition.book.authors,
    bookType: (edition.book.bookType || 'FICTION') as BookType,
    rating: cawpileRating,
    user: sharedReview.user,
    coverDataUrl,
  });

  return new ImageResponse(<ReviewOgCard {...props} />, { ...size, fonts });
}
