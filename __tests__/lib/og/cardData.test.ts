/**
 * Tests for OG card data mappers
 */
import {
  truncate,
  firstNonBlank,
  buildFacets,
  buildReviewCardProps,
  buildBookCardProps,
} from '@/lib/og/cardData';
import { BookType } from '@/types/cawpile';

const fullRating = {
  average: 9.4,
  characters: 10,
  atmosphere: 10,
  writing: 10,
  plot: 10,
  intrigue: 9,
  logic: null,
  enjoyment: 10,
};

describe('truncate', () => {
  test('leaves a short string untouched', () => {
    expect(truncate('The Fifth Season', 60)).toBe('The Fifth Season');
  });

  test('leaves a string of exactly max length untouched', () => {
    expect(truncate('abcde', 5)).toBe('abcde');
  });

  test('adds an ellipsis when over max', () => {
    expect(truncate('abcdef', 5)).toBe('abcd…');
  });

  test('trims trailing whitespace before the ellipsis', () => {
    expect(truncate('abcd     ef', 6)).toBe('abcd…');
  });

  test('does not split a surrogate pair at the truncation boundary', () => {
    const value = '🏠'.repeat(61);
    expect(truncate(value, 60)).toBe(`${'🏠'.repeat(59)}…`);
  });

  test('leaves astral-plane strings at or under max untouched', () => {
    const value = '🏠'.repeat(60);
    expect(truncate(value, 60)).toBe(value);
  });
});

describe('firstNonBlank', () => {
  test('returns the first non-blank value', () => {
    expect(firstNonBlank(null, '', '  ', 'chad3814')).toBe('chad3814');
  });

  test('returns undefined when every value is blank', () => {
    expect(firstNonBlank(null, undefined, '   ')).toBeUndefined();
  });
});

describe('buildFacets', () => {
  test('spells CAWPILE for fiction', () => {
    const letters = buildFacets(fullRating, BookType.FICTION).map((f) => f.letter);
    expect(letters).toEqual(['C', 'A', 'W', 'P', 'I', 'L', 'E']);
  });

  test('spells CAWPILE for non-fiction', () => {
    const letters = buildFacets(fullRating, BookType.NONFICTION).map((f) => f.letter);
    expect(letters).toEqual(['C', 'A', 'W', 'P', 'I', 'L', 'E']);
  });

  test('maps a skipped facet to a null score', () => {
    const facets = buildFacets(fullRating, BookType.FICTION);
    expect(facets[5]).toEqual({ letter: 'L', score: null });
  });

  test('returns seven null scores when there is no rating', () => {
    const facets = buildFacets(null, BookType.FICTION);
    expect(facets).toHaveLength(7);
    expect(facets.every((f) => f.score === null)).toBe(true);
  });
});

describe('buildReviewCardProps', () => {
  const base = {
    title: 'The Fifth Season',
    authors: ['N. K. Jemisin'],
    bookType: BookType.FICTION,
    rating: fullRating,
    user: { username: 'chad3814', name: 'Chad Walker' },
    coverDataUrl: 'data:image/jpeg;base64,AAAA',
  };

  test('prefers the username for attribution', () => {
    expect(buildReviewCardProps(base).footer).toBe('review by chad3814');
  });

  test('falls back to the display name when there is no username', () => {
    const props = buildReviewCardProps({ ...base, user: { username: null, name: 'Chad Walker' } });
    expect(props.footer).toBe('review by Chad Walker');
  });

  test('falls back to "a reader" when both are blank', () => {
    const props = buildReviewCardProps({ ...base, user: { username: '', name: null } });
    expect(props.footer).toBe('review by a reader');
  });

  test('truncates a very long username so the footer stays on one line', () => {
    const longUsername = 'a'.repeat(100);
    const props = buildReviewCardProps({ ...base, user: { username: longUsername, name: null } });
    expect(props.footer).toHaveLength(48);
    expect(props.footer?.endsWith('…')).toBe(true);
  });

  test('joins multiple authors', () => {
    const props = buildReviewCardProps({ ...base, authors: ['Ann Leckie', 'Martha Wells'] });
    expect(props.authors).toBe('Ann Leckie, Martha Wells');
  });

  test('falls back to "Unknown author" for an empty author list', () => {
    expect(buildReviewCardProps({ ...base, authors: [] }).authors).toBe('Unknown author');
  });

  test('carries the average through for the /10 display', () => {
    expect(buildReviewCardProps(base).average).toBe(9.4);
  });

  test('has a null average when there is no rating', () => {
    expect(buildReviewCardProps({ ...base, rating: null }).average).toBeNull();
  });

  test('derives the star count from the average', () => {
    expect(buildReviewCardProps(base).stars).toBe(5);
  });

  test('reports hasRating false and zero stars with no rating', () => {
    const props = buildReviewCardProps({ ...base, rating: null });
    expect(props.hasRating).toBe(false);
    expect(props.stars).toBe(0);
  });

  test('passes the cover data URL through', () => {
    expect(buildReviewCardProps(base).coverDataUrl).toBe('data:image/jpeg;base64,AAAA');
  });
});

describe('buildBookCardProps', () => {
  const base = {
    title: 'The Fifth Season',
    authors: ['N. K. Jemisin'],
    bookType: BookType.FICTION,
    aggregatedRating: { ...fullRating, average: 8.3 },
    totalRatingCount: 12,
    coverDataUrl: null,
  };

  test('pluralises the rating count', () => {
    expect(buildBookCardProps(base).footer).toBe('average of 12 ratings');
  });

  test('uses the singular for one rating', () => {
    expect(buildBookCardProps({ ...base, totalRatingCount: 1 }).footer).toBe('average of 1 rating');
  });

  test('reports hasRating false when there is no aggregate', () => {
    const props = buildBookCardProps({ ...base, aggregatedRating: null, totalRatingCount: 0 });
    expect(props.hasRating).toBe(false);
    expect(props.footer).toBe('average of 0 ratings');
  });

  test('keeps decimal aggregate scores', () => {
    const props = buildBookCardProps({
      ...base,
      aggregatedRating: { ...fullRating, average: 8.3, characters: 8.3 },
    });
    expect(props.facets[0]).toEqual({ letter: 'C', score: 8.3 });
  });
});
