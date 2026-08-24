import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/siteUrl';

/**
 * Only authenticated or machine-facing areas are disallowed.
 *
 * Nothing here may overlap a page that relies on a `noindex` meta tag: a
 * crawler blocked by robots.txt never fetches the page, so it never sees the
 * tag, and the URL can still surface in results. Pages that must stay out of
 * the index say so in their own metadata instead.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/dashboard/', '/settings', '/admin/', '/auth/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
