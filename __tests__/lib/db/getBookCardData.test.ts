jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    book: { findUnique: jest.fn() },
    cawpileRating: { aggregate: jest.fn(), count: jest.fn() },
  },
}));

import prisma from '@/lib/prisma';
import { getBookCardData } from '@/lib/db/getBookPageData';

const mockPrisma = prisma as jest.Mocked<typeof prisma>;

function makeBook(overrides: Record<string, unknown> = {}) {
  return {
    id: 'book-1',
    title: 'The Final Empire',
    authors: ['Brandon Sanderson'],
    bookType: 'FICTION',
    editions: [
      {
        id: 'ed-1',
        title: null,
        defaultCoverProvider: null,
        googleBook: { imageUrl: 'https://example.com/cover.jpg', description: null },
        hardcoverBook: null,
        ibdbBook: null,
      },
    ],
    ...overrides,
  };
}

describe('getBookCardData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns null when the book does not exist', async () => {
    (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(null);

    const result = await getBookCardData('missing-book');

    expect(result).toBeNull();
    expect(mockPrisma.cawpileRating.aggregate).not.toHaveBeenCalled();
    expect(mockPrisma.cawpileRating.count).not.toHaveBeenCalled();
  });

  it('returns null when the book has no editions', async () => {
    (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(makeBook({ editions: [] }));

    const result = await getBookCardData('book-1');

    expect(result).toBeNull();
  });

  it('returns card data with aggregated rating when ratings exist', async () => {
    (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(makeBook());
    (mockPrisma.cawpileRating.aggregate as jest.Mock).mockResolvedValue({
      _avg: {
        characters: 8.2,
        atmosphere: 7.6,
        writing: 9.1,
        plot: 8.4,
        intrigue: 7.9,
        logic: 8.0,
        enjoyment: 9.3,
        average: 8.36,
      },
    });
    (mockPrisma.cawpileRating.count as jest.Mock).mockResolvedValue(12);

    const result = await getBookCardData('book-1');

    expect(result).not.toBeNull();
    expect(result!.book).toEqual({
      id: 'book-1',
      title: 'The Final Empire',
      authors: ['Brandon Sanderson'],
      bookType: 'FICTION',
    });
    expect(result!.edition.id).toBe('ed-1');
    expect(result!.totalRatingCount).toBe(12);
    expect(result!.aggregatedRating).toEqual({
      characters: 8.2,
      atmosphere: 7.6,
      writing: 9.1,
      plot: 8.4,
      intrigue: 7.9,
      logic: 8,
      enjoyment: 9.3,
      average: 8.4,
    });
  });

  it('returns a null aggregated rating when there are no completed ratings', async () => {
    (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(makeBook());
    (mockPrisma.cawpileRating.aggregate as jest.Mock).mockResolvedValue({
      _avg: {
        characters: null,
        atmosphere: null,
        writing: null,
        plot: null,
        intrigue: null,
        logic: null,
        enjoyment: null,
        average: null,
      },
    });
    (mockPrisma.cawpileRating.count as jest.Mock).mockResolvedValue(0);

    const result = await getBookCardData('book-1');

    expect(result).not.toBeNull();
    expect(result!.aggregatedRating).toBeNull();
    expect(result!.totalRatingCount).toBe(0);
  });

  it('does not query the public reviews table', async () => {
    (mockPrisma.book.findUnique as jest.Mock).mockResolvedValue(makeBook());
    (mockPrisma.cawpileRating.aggregate as jest.Mock).mockResolvedValue({
      _avg: {
        characters: null,
        atmosphere: null,
        writing: null,
        plot: null,
        intrigue: null,
        logic: null,
        enjoyment: null,
        average: null,
      },
    });
    (mockPrisma.cawpileRating.count as jest.Mock).mockResolvedValue(0);

    const result = await getBookCardData('book-1');

    expect(result).not.toBeNull();
    expect(result).not.toHaveProperty('publicReviews');
    expect(result).not.toHaveProperty('reviewsCapped');
  });
});
