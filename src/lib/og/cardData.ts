import {
  BookType,
  CawpileRating,
  convertToStars,
  getFacetConfig,
} from '@/types/cawpile';

export const OG_CARD_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = 'image/png';

const TITLE_MAX_CHARS = 60;
const AUTHORS_MAX_CHARS = 50;

export interface OgFacet {
  letter: string;
  score: number | null;
}

export interface ReviewOgCardProps {
  title: string;
  authors: string;
  coverDataUrl: string | null;
  stars: number;
  facets: OgFacet[];
  /** Attribution line, e.g. "review by chad3814". Null renders the brand mark alone. */
  footer: string | null;
  hasRating: boolean;
}

/** A rating with the seven nullable facets plus the computed average. */
export type OgRating = Partial<CawpileRating> & { average: number };

export interface ReviewCardInput {
  title: string;
  authors: string[];
  bookType: BookType;
  rating: OgRating | null;
  user: { username: string | null; name: string | null };
  coverDataUrl: string | null;
}

export interface BookCardInput {
  title: string;
  authors: string[];
  bookType: BookType;
  aggregatedRating: OgRating | null;
  totalRatingCount: number;
  coverDataUrl: string | null;
}

export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

export function firstNonBlank(
  ...values: (string | null | undefined)[]
): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim() !== '')?.trim();
}

export function buildFacets(
  rating: Partial<CawpileRating> | null,
  bookType: BookType
): OgFacet[] {
  return getFacetConfig(bookType).map((facet) => ({
    letter: facet.name.charAt(0).toUpperCase(),
    score: rating?.[facet.key] ?? null,
  }));
}

function formatAuthors(authors: string[]): string {
  const joined = authors.filter((author) => author.trim() !== '').join(', ');
  return joined === '' ? 'Unknown author' : truncate(joined, AUTHORS_MAX_CHARS);
}

export function buildReviewCardProps(input: ReviewCardInput): ReviewOgCardProps {
  const reviewer = firstNonBlank(input.user.username, input.user.name) ?? 'a reader';

  return {
    title: truncate(input.title, TITLE_MAX_CHARS),
    authors: formatAuthors(input.authors),
    coverDataUrl: input.coverDataUrl,
    stars: input.rating ? convertToStars(input.rating.average) : 0,
    facets: buildFacets(input.rating, input.bookType),
    footer: `review by ${reviewer}`,
    hasRating: input.rating !== null,
  };
}

export function buildBookCardProps(input: BookCardInput): ReviewOgCardProps {
  const count = input.totalRatingCount;

  return {
    title: truncate(input.title, TITLE_MAX_CHARS),
    authors: formatAuthors(input.authors),
    coverDataUrl: input.coverDataUrl,
    stars: input.aggregatedRating ? convertToStars(input.aggregatedRating.average) : 0,
    facets: buildFacets(input.aggregatedRating, input.bookType),
    footer: `average of ${count} rating${count === 1 ? '' : 's'}`,
    hasRating: input.aggregatedRating !== null,
  };
}
