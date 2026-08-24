import type { MetadataRoute } from 'next';
import prisma from '@/lib/prisma';
import { SITE_URL } from '@/lib/siteUrl';

export const revalidate = 3600;

const STATIC_PATHS = ['/', '/about', '/books', '/books/newest', '/books/popular', '/books/top-rated'];

interface AuthorRow {
  name: string;
  updatedAt: Date;
}

function entry(path: string, lastModified: Date): MetadataRoute.Sitemap[number] {
  return { url: `${SITE_URL}${path}`, lastModified };
}

/**
 * Authors live in a String[] on Book rather than their own table, so they are
 * unnested and grouped here. The most recently touched book carrying an author
 * stands in for that author page's last modification.
 */
async function authorEntries(): Promise<MetadataRoute.Sitemap> {
  const rows = await prisma.$queryRawUnsafe<AuthorRow[]>(
    `SELECT a AS name, MAX("updatedAt") AS "updatedAt"
     FROM (SELECT unnest(authors) AS a, "updatedAt" FROM "Book") t
     GROUP BY a`
  );

  return rows
    .filter((row) => row.name.trim() !== '')
    .map((row) => entry(`/a/${encodeURIComponent(row.name)}`, row.updatedAt));
}

async function dynamicEntries(): Promise<MetadataRoute.Sitemap> {
  const [books, authors, profiles, sharedReviews] = await Promise.all([
    prisma.book.findMany({ select: { id: true, updatedAt: true } }),
    authorEntries(),
    prisma.user.findMany({
      where: { profileEnabled: true, username: { not: null } },
      select: { username: true, updatedAt: true },
    }),
    prisma.sharedReview.findMany({ select: { shareToken: true, updatedAt: true } }),
  ]);

  return [
    ...books.map((book) => entry(`/b/${book.id}`, book.updatedAt)),
    ...authors,
    ...profiles.map((profile) =>
      entry(`/u/${encodeURIComponent(profile.username as string)}`, profile.updatedAt)
    ),
    ...sharedReviews.map((review) =>
      entry(`/share/reviews/${review.shareToken}`, review.updatedAt)
    ),
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticEntries = STATIC_PATHS.map((path) => entry(path, now));

  try {
    return [...staticEntries, ...(await dynamicEntries())];
  } catch (error) {
    // A sitemap serving only the static pages is recoverable; a 500 gets the
    // whole file dropped from Search Console until the next successful fetch.
    console.error('sitemap: failed to load dynamic entries', error);
    return staticEntries;
  }
}
