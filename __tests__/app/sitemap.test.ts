/**
 * Tests for the sitemap route
 */
import sitemap from '@/app/sitemap';
import { SITE_URL } from '@/lib/siteUrl';
import prisma from '@/lib/prisma';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    book: { findMany: jest.fn() },
    user: { findMany: jest.fn() },
    sharedReview: { findMany: jest.fn() },
    $queryRawUnsafe: jest.fn(),
  },
}));

const mockPrisma = prisma as unknown as {
  book: { findMany: jest.Mock };
  user: { findMany: jest.Mock };
  sharedReview: { findMany: jest.Mock };
  $queryRawUnsafe: jest.Mock;
};

const MODIFIED = new Date('2026-08-01T00:00:00Z');

const STATIC_URLS = [
  `${SITE_URL}/`,
  `${SITE_URL}/about`,
  `${SITE_URL}/books`,
  `${SITE_URL}/books/newest`,
  `${SITE_URL}/books/popular`,
  `${SITE_URL}/books/top-rated`,
];

function primeHappyPath() {
  mockPrisma.book.findMany.mockResolvedValue([{ id: 'book1', updatedAt: MODIFIED }]);
  mockPrisma.$queryRawUnsafe.mockResolvedValue([{ name: 'N. K. Jemisin', updatedAt: MODIFIED }]);
  mockPrisma.user.findMany.mockResolvedValue([{ username: 'chad3814', updatedAt: MODIFIED }]);
  mockPrisma.sharedReview.findMany.mockResolvedValue([
    { shareToken: 'V1StGXR8Z5jdHi6BmyT7L', updatedAt: MODIFIED },
  ]);
}

describe('sitemap', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    primeHappyPath();
  });

  test('includes every static page', async () => {
    const urls = (await sitemap()).map((e) => e.url);
    for (const url of STATIC_URLS) {
      expect(urls).toContain(url);
    }
  });

  test('includes one entry per group with the right path prefix', async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toContain(`${SITE_URL}/b/book1`);
    expect(urls).toContain(`${SITE_URL}/u/chad3814`);
    expect(urls).toContain(`${SITE_URL}/share/reviews/V1StGXR8Z5jdHi6BmyT7L`);
  });

  test('percent-encodes author names', async () => {
    mockPrisma.$queryRawUnsafe.mockResolvedValue([
      { name: 'Ann Leckie & Co.', updatedAt: MODIFIED },
    ]);

    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toContain(`${SITE_URL}/a/Ann%20Leckie%20%26%20Co.`);
  });

  test('round-trips an encoded author name back to the original', async () => {
    const name = 'Ann Leckie & Co.';
    mockPrisma.$queryRawUnsafe.mockResolvedValue([{ name, updatedAt: MODIFIED }]);

    const authorUrl = (await sitemap()).map((e) => e.url).find((u) => u.includes('/a/'));
    const encoded = authorUrl!.replace(`${SITE_URL}/a/`, '');
    expect(decodeURIComponent(encoded)).toBe(name);
  });

  test('skips blank author names', async () => {
    mockPrisma.$queryRawUnsafe.mockResolvedValue([
      { name: '   ', updatedAt: MODIFIED },
      { name: 'Real Author', updatedAt: MODIFIED },
    ]);

    const authorUrls = (await sitemap()).map((e) => e.url).filter((u) => u.includes('/a/'));
    expect(authorUrls).toHaveLength(1);
  });

  test('carries lastModified from updatedAt', async () => {
    const bookEntry = (await sitemap()).find((e) => e.url === `${SITE_URL}/b/book1`);
    expect(bookEntry?.lastModified).toEqual(MODIFIED);
  });

  test('only lists profiles that are public and named', async () => {
    await sitemap();
    expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { profileEnabled: true, username: { not: null } },
      })
    );
  });

  test('degrades to the static pages when a query fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockPrisma.book.findMany.mockRejectedValue(new Error('db down'));

    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual(STATIC_URLS);
  });

  test('does not throw when the database is unreachable', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockPrisma.$queryRawUnsafe.mockRejectedValue(new Error('db down'));

    await expect(sitemap()).resolves.toBeDefined();
  });
});
