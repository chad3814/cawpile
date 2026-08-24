/**
 * Tests for the robots route
 */
import robots from '@/app/robots';
import { SITE_URL } from '@/lib/siteUrl';

describe('robots', () => {
  test('allows crawling the site root', () => {
    const [rule] = [robots().rules].flat();
    expect(rule.userAgent).toBe('*');
    expect(rule.allow).toBe('/');
  });

  test('disallows authenticated and machine-facing areas', () => {
    const [rule] = [robots().rules].flat();
    expect(rule.disallow).toEqual(
      expect.arrayContaining(['/api/', '/dashboard/', '/settings', '/admin/', '/auth/'])
    );
  });

  test('does not disallow any publicly indexable content route', () => {
    const [rule] = [robots().rules].flat();
    const disallowed = [rule.disallow].flat().filter(Boolean) as string[];
    // Blocking these would stop crawlers reading the pages' own robots meta.
    for (const publicPrefix of ['/b/', '/a/', '/u/', '/books', '/share/']) {
      expect(disallowed).not.toContain(publicPrefix);
    }
  });

  test('points at the sitemap and host', () => {
    expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    expect(robots().host).toBe(SITE_URL);
  });
});
