# Review Share Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render a 1200×630 Open Graph card — cover, title, authors, stars, and the seven CAWPILE facet scores — for shared review links and public book pages, so Slack/Discord/iMessage unfurls show the review instead of a bare title.

**Architecture:** Two colocated `opengraph-image.tsx` files (Next's file convention, so Next emits the `og:image` tags itself) render one shared `ReviewOgCard` component through `ImageResponse` from `next/og`. All data shaping happens in pure mappers in `src/lib/og/` so the logic is unit-testable without rendering a PNG. Cover images are fetched to data URLs up front rather than handed to Satori as remote URLs, because a failed fetch inside Satori throws and breaks the whole unfurl.

**Tech Stack:** Next.js 16.2.6 (App Router), React 19.1, TypeScript, Prisma 6.15, `next/og` (bundled `@vercel/og` + Satori), Jest 30 + React Testing Library.

**Spec:** `docs/superpowers/specs/2026-08-22-review-share-preview-design.md`

## Global Constraints

- Work in the `feat/review-share-preview` worktree at `worktrees/review-share-preview/`. The spec is already committed there as `b487c8e`.
- Card size is exactly `1200 × 630`; content type `image/png`.
- **No new npm dependencies.** `next/og` ships with Next 16.2.6.
- **Never use the `any` or `unknown` TypeScript types** (project rule).
- 2-space indents; always terminate statements with semicolons where optional (project rule).
- Imports use the `@/` prefix for `src/` (project rule).
- **Satori is not a browser.** It renders JSX to SVG with a CSS subset. Three rules follow, and violating them produces a silently wrong image rather than an error:
  1. Flexbox only — no grid, no floats. Any element with more than one child needs an explicit `display: 'flex'`.
  2. Inline styles only — no Tailwind classes, no stylesheets.
  3. No system fonts — every glyph must come from font data passed to `ImageResponse`. No emoji without an emoji font.
- Colors and the score-color function come from the existing `src/lib/image/imageTheme.ts`. Do not introduce new color constants.
- **Do not commit until the step that says to commit.** Never push.

### On the project's testing skill

`.claude/skills/spekka-testing-test-writing` says to write minimal tests, cover
only core user flows, and defer edge-case testing. Chad's standing instruction is
that a new feature needs unit tests, and that instruction wins. The suites here
are scoped accordingly:

- `cardData` and `ReviewOgCard` cover the core flow — the card a reader actually
  sees — and nothing else.
- `fetchCover`'s failure cases are not incidental edge cases. The module exists
  *because* a failed cover fetch inside Satori throws and takes the whole unfurl
  down; "returns null instead of throwing" is its entire contract, and the
  project's own error-handling skill calls for exactly this graceful degradation.

Do not add tests beyond these three suites. In particular, do not try to assert
on the PNG bytes.

---

### Task 1: Card data mappers

Pure functions that turn either data source into one identical props shape, so `ReviewOgCard` never learns where its data came from. Everything testable about this feature lives here.

**Files:**
- Create: `src/lib/og/cardData.ts`
- Test: `__tests__/lib/og/cardData.test.ts`

**Interfaces:**
- Consumes: `getFacetConfig`, `convertToStars`, `BookType`, `CawpileRating` from `@/types/cawpile` (all already exist).
- Produces: `OG_CARD_SIZE`, `OG_CONTENT_TYPE`, `OgFacet`, `ReviewOgCardProps`, `ReviewCardInput`, `BookCardInput`, `truncate`, `firstNonBlank`, `buildFacets`, `buildReviewCardProps`, `buildBookCardProps`.

Background the implementer needs:

- `getFacetConfig(bookType)` returns 7 facets in CAWPILE order. Fiction facet names are `Characters, Atmosphere, Writing, Plot, Intrigue, Logic, Enjoyment`; non-fiction are `Credibility/Research, Authenticity/Uniqueness, Writing, Personal Impact, Intrigue, Logic/Informativeness, Enjoyment`. Both spell CAWPILE from their first letters, which is why one letter row serves both. Derive letters with `.charAt(0).toUpperCase()` — the same derivation `src/components/share/PublicCawpileFacetDisplay.tsx:26` uses.
- `convertToStars(average)` returns an integer 0–5.
- Each facet score is nullable (the rater can skip a facet). Aggregate scores from the book page are decimals such as `8.3`.

- [ ] **Step 1: Write the failing test**

Create `__tests__/lib/og/cardData.test.ts`:

```ts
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

  test('joins multiple authors', () => {
    const props = buildReviewCardProps({ ...base, authors: ['Ann Leckie', 'Martha Wells'] });
    expect(props.authors).toBe('Ann Leckie, Martha Wells');
  });

  test('falls back to "Unknown author" for an empty author list', () => {
    expect(buildReviewCardProps({ ...base, authors: [] }).authors).toBe('Unknown author');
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run test -- __tests__/lib/og/cardData.test.ts`
Expected: FAIL — `Cannot find module '@/lib/og/cardData'`.

- [ ] **Step 3: Write the implementation**

Create `src/lib/og/cardData.ts`:

```ts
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm run test -- __tests__/lib/og/cardData.test.ts`
Expected: PASS, 22 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/og/cardData.ts __tests__/lib/og/cardData.test.ts
git commit -m "feat(og): add card data mappers for review share previews"
```

---

### Task 2: Cover fetching

**Files:**
- Create: `src/lib/og/fetchCover.ts`
- Test: `__tests__/lib/og/fetchCover.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `fetchCoverAsDataUrl(url: string | undefined | null): Promise<string | null>`.

Why this exists: handing Satori `<img src={remoteUrl}>` makes Satori fetch it during render, and a hang or 404 throws out of `ImageResponse`, breaking the entire unfurl. Fetching first and passing a data URL means a bad cover degrades to a placeholder box. Note `getCoverImageUrl` returns `string | undefined`, so the parameter accepts `undefined` as well as `null`.

- [ ] **Step 1: Write the failing test**

Create `__tests__/lib/og/fetchCover.test.ts`:

The `@jest-environment node` docblock is required. The default jsdom environment
does not provide `fetch`, `Response`, or `AbortSignal.timeout`, and this is a
server-only module. Forty existing test files in `__tests__/` already use this
docblock. Using the real `Response` constructor also keeps the mocks free of
`unknown` casts.

```ts
/**
 * @jest-environment node
 */
import { fetchCoverAsDataUrl } from '@/lib/og/fetchCover';

function imageResponse(bytes: Uint8Array, contentType = 'image/jpeg'): Response {
  return new Response(bytes, { status: 200, headers: { 'content-type': contentType } });
}

describe('fetchCoverAsDataUrl', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('returns null for a null url without fetching', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch');

    expect(await fetchCoverAsDataUrl(null)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('returns null for an undefined url', async () => {
    expect(await fetchCoverAsDataUrl(undefined)).toBeNull();
  });

  test('returns null for an empty url', async () => {
    expect(await fetchCoverAsDataUrl('')).toBeNull();
  });

  test('returns a data url on success', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(imageResponse(new Uint8Array([1, 2, 3])));

    const result = await fetchCoverAsDataUrl('https://books.google.com/cover.jpg');
    expect(result).toBe(`data:image/jpeg;base64,${Buffer.from([1, 2, 3]).toString('base64')}`);
  });

  test('strips charset parameters from the content type', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(imageResponse(new Uint8Array([1]), 'image/png; charset=binary'));

    const result = await fetchCoverAsDataUrl('https://example.com/cover.png');
    expect(result?.startsWith('data:image/png;base64,')).toBe(true);
  });

  test('returns null on a non-ok response', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('nope', { status: 404 }));

    expect(await fetchCoverAsDataUrl('https://example.com/missing.jpg')).toBeNull();
  });

  test('returns null for a non-image content type', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(imageResponse(new Uint8Array([1]), 'text/html'));

    expect(await fetchCoverAsDataUrl('https://example.com/notanimage')).toBeNull();
  });

  test('returns null for an empty body', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(imageResponse(new Uint8Array([])));

    expect(await fetchCoverAsDataUrl('https://example.com/empty.jpg')).toBeNull();
  });

  test('returns null for a body over the size cap', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(imageResponse(new Uint8Array(2 * 1024 * 1024 + 1)));

    expect(await fetchCoverAsDataUrl('https://example.com/huge.jpg')).toBeNull();
  });

  test('returns null when the fetch rejects (timeout or network error)', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new DOMException('The operation was aborted.', 'TimeoutError'));

    expect(await fetchCoverAsDataUrl('https://example.com/slow.jpg')).toBeNull();
  });

  test('passes an abort signal to fetch', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(imageResponse(new Uint8Array([1])));

    await fetchCoverAsDataUrl('https://example.com/cover.jpg');

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://example.com/cover.jpg',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run test -- __tests__/lib/og/fetchCover.test.ts`
Expected: FAIL — `Cannot find module '@/lib/og/fetchCover'`.

- [ ] **Step 3: Write the implementation**

Create `src/lib/og/fetchCover.ts`:

```ts
const FETCH_TIMEOUT_MS = 3000;
const MAX_COVER_BYTES = 2 * 1024 * 1024;

/**
 * Fetch a cover image and return it as a base64 data URL.
 *
 * Satori fetches remote <img> sources during render, and any failure there
 * throws out of ImageResponse and breaks the whole unfurl. Resolving the image
 * up front means a missing or slow cover degrades to a placeholder instead.
 *
 * Returns null — never throws — for every failure mode.
 */
export async function fetchCoverAsDataUrl(
  url: string | undefined | null
): Promise<string | null> {
  if (!url) return null;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) return null;

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.startsWith('image/')) return null;

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_COVER_BYTES) return null;

    const mimeType = contentType.split(';')[0].trim();
    return `data:${mimeType};base64,${Buffer.from(buffer).toString('base64')}`;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm run test -- __tests__/lib/og/fetchCover.test.ts`
Expected: PASS, 11 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/og/fetchCover.ts __tests__/lib/og/fetchCover.test.ts
git commit -m "feat(og): add resilient cover fetching for share preview cards"
```

---

### Task 3: The card component

**Files:**
- Create: `src/components/share/ReviewOgCard.tsx`
- Test: `__tests__/components/ReviewOgCard.test.tsx`

**Interfaces:**
- Consumes: `ReviewOgCardProps` from `@/lib/og/cardData` (Task 1); `BG_COLOR`, `TEXT_COLOR`, `TEXT_MUTED_COLOR`, `ACCENT_COLOR`, `BORDER_COLOR`, `getScoreColor` from `@/lib/image/imageTheme`.
- Produces: default export `ReviewOgCard(props: ReviewOgCardProps)`.

Constraints specific to this file, all from the Satori rules in Global Constraints:

- Every multi-child element needs `display: 'flex'` set explicitly.
- Stars are inline `<svg>`, **not** the ⭐ emoji — there is no emoji font loaded.
- The brand mark is `public/book-icon.svg` inlined as JSX. Its path data is copied below; it is a stroke-based icon already coloured `#f97316`, which is `ACCENT_COLOR`.
- The cover uses a bare `<img>`, which trips `@next/next/no-img-element`. Disable that rule on the line, exactly as `src/components/share/ReviewImageTemplate.tsx:146` already does.
- This is **not** a `'use client'` component. It renders inside `ImageResponse` on the server.

- [ ] **Step 1: Write the failing test**

Create `__tests__/components/ReviewOgCard.test.tsx`:

```tsx
/**
 * Tests for the ReviewOgCard share-preview component
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import ReviewOgCard from '@/components/share/ReviewOgCard';
import { ReviewOgCardProps } from '@/lib/og/cardData';

const baseProps: ReviewOgCardProps = {
  title: 'The Fifth Season',
  authors: 'N. K. Jemisin',
  coverDataUrl: 'data:image/jpeg;base64,AAAA',
  stars: 5,
  facets: [
    { letter: 'C', score: 10 },
    { letter: 'A', score: 10 },
    { letter: 'W', score: 10 },
    { letter: 'P', score: 10 },
    { letter: 'I', score: 9 },
    { letter: 'L', score: null },
    { letter: 'E', score: 10 },
  ],
  footer: 'review by chad3814',
  hasRating: true,
};

describe('ReviewOgCard', () => {
  test('renders the title and authors', () => {
    render(<ReviewOgCard {...baseProps} />);
    expect(screen.getByText('The Fifth Season')).toBeInTheDocument();
    expect(screen.getByText('N. K. Jemisin')).toBeInTheDocument();
  });

  test('renders all seven CAWPILE letters', () => {
    render(<ReviewOgCard {...baseProps} />);
    for (const letter of ['C', 'A', 'W', 'P', 'I', 'L', 'E']) {
      expect(screen.getByText(letter)).toBeInTheDocument();
    }
  });

  test('renders a dash for a skipped facet', () => {
    render(<ReviewOgCard {...baseProps} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  test('renders the scores', () => {
    render(<ReviewOgCard {...baseProps} />);
    expect(screen.getAllByText('10')).toHaveLength(5);
    expect(screen.getByText('9')).toBeInTheDocument();
  });

  test('renders the attribution and brand mark', () => {
    render(<ReviewOgCard {...baseProps} />);
    expect(screen.getByText('review by chad3814 on')).toBeInTheDocument();
    expect(screen.getByText('cawpile.org')).toBeInTheDocument();
  });

  test('renders the brand mark alone when there is no attribution', () => {
    render(<ReviewOgCard {...baseProps} footer={null} />);
    expect(screen.queryByText(/review by/)).not.toBeInTheDocument();
    expect(screen.getByText('cawpile.org')).toBeInTheDocument();
  });

  test('renders a placeholder when there is no cover', () => {
    render(<ReviewOgCard {...baseProps} coverDataUrl={null} />);
    expect(screen.getByText('No cover')).toBeInTheDocument();
  });

  test('renders the cover image when present', () => {
    const { container } = render(<ReviewOgCard {...baseProps} />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'data:image/jpeg;base64,AAAA');
  });

  test('replaces the score row with a notice when unrated', () => {
    render(<ReviewOgCard {...baseProps} hasRating={false} />);
    expect(screen.getByText('Not yet rated')).toBeInTheDocument();
    expect(screen.queryByText('C')).not.toBeInTheDocument();
  });

  test('renders five star glyphs', () => {
    const { container } = render(<ReviewOgCard {...baseProps} />);
    expect(container.querySelectorAll('[data-testid="og-star"]')).toHaveLength(5);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run test -- __tests__/components/ReviewOgCard.test.tsx`
Expected: FAIL — `Cannot find module '@/components/share/ReviewOgCard'`.

- [ ] **Step 3: Write the implementation**

Create `src/components/share/ReviewOgCard.tsx`:

```tsx
import { ReviewOgCardProps } from '@/lib/og/cardData';
import {
  ACCENT_COLOR,
  BG_COLOR,
  BORDER_COLOR,
  TEXT_COLOR,
  TEXT_MUTED_COLOR,
  getScoreColor,
} from '@/lib/image/imageTheme';

const CARD_WIDTH = 1200;
const CARD_HEIGHT = 630;
const COVER_WIDTH = 260;
const COVER_HEIGHT = 390;
const PLACEHOLDER_BG = '#334155';

const STAR_PATH =
  'M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z';

/** Path data copied verbatim from public/book-icon.svg. */
const BOOK_ICON_PATH =
  'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253';

/**
 * The 1200x630 Open Graph card for shared reviews and public book pages.
 *
 * Rendered by Satori inside ImageResponse, which supports only flexbox and
 * inline styles and has no system fonts — hence SVG stars rather than emoji
 * and an explicit display:flex on every multi-child element.
 */
export default function ReviewOgCard({
  title,
  authors,
  coverDataUrl,
  stars,
  facets,
  footer,
  hasRating,
}: ReviewOgCardProps) {
  return (
    <div
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: BG_COLOR,
        color: TEXT_COLOR,
        padding: 48,
        fontFamily: 'Geist',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'row' }}>
        {coverDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverDataUrl}
            alt=""
            width={COVER_WIDTH}
            height={COVER_HEIGHT}
            style={{ objectFit: 'cover', borderRadius: 12 }}
          />
        ) : (
          <div
            style={{
              width: COVER_WIDTH,
              height: COVER_HEIGHT,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 12,
              backgroundColor: PLACEHOLDER_BG,
              color: TEXT_MUTED_COLOR,
              fontSize: 22,
            }}
          >
            No cover
          </div>
        )}

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minWidth: 0,
            marginLeft: 40,
          }}
        >
          <div style={{ fontSize: 56, fontWeight: 700, lineHeight: 1.15 }}>{title}</div>
          <div style={{ fontSize: 30, color: TEXT_MUTED_COLOR, marginTop: 14 }}>{authors}</div>

          {hasRating ? (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', flexDirection: 'row', marginTop: 26 }}>
                {[0, 1, 2, 3, 4].map((index) => (
                  <svg
                    key={index}
                    data-testid="og-star"
                    width={36}
                    height={36}
                    viewBox="0 0 24 24"
                    style={{ marginRight: 6 }}
                  >
                    <path d={STAR_PATH} fill={index < stars ? ACCENT_COLOR : BORDER_COLOR} />
                  </svg>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'row', marginTop: 40 }}>
                {facets.map((facet, index) => (
                  <div
                    key={`${facet.letter}-${index}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      width: 108,
                    }}
                  >
                    <div style={{ fontSize: 40, fontWeight: 700 }}>{facet.letter}</div>
                    <div
                      style={{
                        fontSize: 34,
                        fontWeight: 700,
                        marginTop: 8,
                        color: facet.score === null ? TEXT_MUTED_COLOR : getScoreColor(facet.score),
                      }}
                    >
                      {facet.score === null ? '—' : String(facet.score)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 34, color: TEXT_MUTED_COLOR, marginTop: 40 }}>
              Not yet rated
            </div>
          )}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          fontSize: 22,
          color: TEXT_MUTED_COLOR,
        }}
      >
        {footer ? <div>{`${footer} on`}</div> : null}
        <svg
          width={28}
          height={28}
          viewBox="0 0 24 24"
          fill="none"
          stroke={ACCENT_COLOR}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ marginLeft: footer ? 10 : 0, marginRight: 8 }}
        >
          <path d={BOOK_ICON_PATH} />
        </svg>
        <div style={{ color: ACCENT_COLOR, fontWeight: 700 }}>cawpile.org</div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm run test -- __tests__/components/ReviewOgCard.test.tsx`
Expected: PASS, 10 tests.

- [ ] **Step 5: Commit**

```bash
git add src/components/share/ReviewOgCard.tsx __tests__/components/ReviewOgCard.test.tsx
git commit -m "feat(og): add ReviewOgCard share preview card component"
```

---

### Task 4: Font loading

**Files:**
- Create: `src/lib/og/fonts/Geist-Regular.ttf` (binary, ~73 KB)
- Create: `src/lib/og/fonts/Geist-Bold.ttf` (binary, ~73 KB)
- Create: `src/lib/og/fonts.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `OgFont` interface and `loadOgFonts(): Promise<OgFont[]>`.

Why both weights are vendored: `@vercel/og` bundles only `Geist-Regular.ttf` as its default. Once you pass a `fonts` array, relying on that bundled default as an implicit fallback is undocumented behaviour, so supply both weights explicitly and leave nothing to chance. Satori cannot read `.woff2`, which rules out reusing the `next/font` cache — these must be `.ttf`. Geist is the app's font already (`src/app/layout.tsx` loads it via `next/font/google`).

No unit test: this module is pure I/O with no branching. It is exercised by the render verification in Tasks 5 and 6.

- [ ] **Step 1: Download the two font files**

The commands below were verified to work on 2026-08-22. The old `User-Agent` is what makes Google Fonts serve TTF instead of WOFF2.

```bash
mkdir -p src/lib/og/fonts
for WEIGHT in 400:Regular 700:Bold; do
  W="${WEIGHT%%:*}"; NAME="${WEIGHT##*:}"
  URL=$(curl -sL "https://fonts.googleapis.com/css2?family=Geist:wght@${W}" \
    -H "User-Agent: Mozilla/4.0" | grep -oE 'https://[^)]*\.ttf' | head -1)
  curl -sL "$URL" -o "src/lib/og/fonts/Geist-${NAME}.ttf"
done
ls -l src/lib/og/fonts/
```

Expected: two files, roughly 70–75 KB each.

- [ ] **Step 2: Verify the files are real TrueType fonts of the right weight**

```bash
file src/lib/og/fonts/Geist-*.ttf
```

Expected: both report `TrueType Font data`. If either is HTML or zero bytes, the Google Fonts URL scrape failed — do not proceed, fix the download first.

- [ ] **Step 3: Write the implementation**

Create `src/lib/og/fonts.ts`:

```ts
export interface OgFont {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 700;
  style: 'normal';
}

let cachedFonts: OgFont[] | null = null;

/**
 * Load the Geist weights used by the OG card.
 *
 * Satori has no system fonts, so every weight the card renders must be passed
 * to ImageResponse explicitly. The `new URL(..., import.meta.url)` form is the
 * pattern Next documents for route assets — it makes the bundler trace the
 * files into the deployment, which `path.join(process.cwd(), ...)` does not.
 */
export async function loadOgFonts(): Promise<OgFont[]> {
  if (cachedFonts) return cachedFonts;

  const [regular, bold] = await Promise.all([
    fetch(new URL('./fonts/Geist-Regular.ttf', import.meta.url)).then((res) => res.arrayBuffer()),
    fetch(new URL('./fonts/Geist-Bold.ttf', import.meta.url)).then((res) => res.arrayBuffer()),
  ]);

  cachedFonts = [
    { name: 'Geist', data: regular, weight: 400, style: 'normal' },
    { name: 'Geist', data: bold, weight: 700, style: 'normal' },
  ];

  return cachedFonts;
}
```

- [ ] **Step 4: Verify it type-checks**

Run: `npx tsc --noEmit`
Expected: no errors.

**If Task 5's render verification later shows the fonts fail to load at runtime** (a blank or tofu-glyph image), the fallback is to read them from disk instead: replace the `fetch(new URL(...))` calls with `fs.promises.readFile(path.join(process.cwd(), 'src/lib/og/fonts/Geist-Bold.ttf'))` and add to `next.config.ts`:

```ts
outputFileTracingIncludes: {
  '/share/reviews/[shareToken]/opengraph-image': ['./src/lib/og/fonts/**'],
  '/b/[bookId]/opengraph-image': ['./src/lib/og/fonts/**'],
},
```

Use `fs.promises`, never `fs.readFileSync` (project rule).

- [ ] **Step 5: Commit**

```bash
git add src/lib/og/fonts.ts src/lib/og/fonts/Geist-Regular.ttf src/lib/og/fonts/Geist-Bold.ttf
git commit -m "feat(og): vendor Geist TTFs and add font loader for OG rendering"
```

---

### Task 5: Shared review OG image route

**Files:**
- Create: `src/app/share/reviews/[shareToken]/opengraph-image.tsx`

**Interfaces:**
- Consumes: `buildReviewCardProps`, `OG_CARD_SIZE`, `OG_CONTENT_TYPE`, `ReviewOgCardProps` (Task 1); `fetchCoverAsDataUrl` (Task 2); `ReviewOgCard` (Task 3); `loadOgFonts` (Task 4); the existing `getCoverImageUrl` and `prisma` singleton.
- Produces: the route itself. Nothing imports it.

Two details that are easy to get wrong:

- **Include all four provider relations.** `getCoverImageUrl` falls back Hardcover → Google → IBDB → Amazon. The page's own query at `src/app/share/reviews/[shareToken]/page.tsx` selects only `googleBook` and `amazonBook`; copying that would silently lose Hardcover and IBDB covers. Select all four here.
- **`Book.bookType` is `BookType | null` in Prisma and is a different type from the `BookType` enum in `@/types/cawpile`.** Bridge it with the cast the codebase already uses at `src/components/book/BookPageClient.tsx:93`: `(book.bookType || 'FICTION') as BookType`.

- [ ] **Step 1: Write the implementation**

Create `src/app/share/reviews/[shareToken]/opengraph-image.tsx`:

```tsx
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
```

- [ ] **Step 2: Verify it type-checks and lints**

Run: `npx tsc --noEmit && npx eslint src/app/share/reviews src/lib/og src/components/share/ReviewOgCard.tsx`
Expected: no errors.

- [ ] **Step 3: Render the image and look at it**

This is the only way to catch a Satori layout mistake — the tests cannot see the PNG.

```bash
npm run dev
```

In a second terminal, get a real share token and fetch the image:

```bash
TOKEN=$(npx tsx -e "import p from './src/lib/prisma'; p.sharedReview.findFirst({select:{shareToken:true}}).then(r=>{console.log(r?.shareToken ?? 'NONE');process.exit(0)})")
echo "token: $TOKEN"
curl -s -o /tmp/og-review.png -w '%{http_code} %{content_type} %{size_download}\n' \
  "http://localhost:3000/share/reviews/$TOKEN/opengraph-image"
file /tmp/og-review.png
```

Expected: `200 image/png` and a size over 10000 bytes; `file` reports `PNG image data, 1200 x 630`.

If the token is `NONE`, share a review from the dashboard first to create one.

- [ ] **Step 4: Inspect the rendered card**

Open `/tmp/og-review.png` and confirm: the cover renders (not the placeholder), the title is **bold** (if it looks the same weight as the authors line, the bold font did not load — apply the Task 4 fallback), all seven letters and their scores appear, skipped facets show `—`, and the footer reads `review by <name> on 📖 cawpile.org`.

- [ ] **Step 5: Commit**

```bash
git add src/app/share/reviews/\[shareToken\]/opengraph-image.tsx
git commit -m "feat(share): add OG image route for shared review links"
```

---

### Task 6: Public book page OG image route

**Files:**
- Create: `src/app/b/[bookId]/opengraph-image.tsx`

**Interfaces:**
- Consumes: `buildBookCardProps`, `OG_CARD_SIZE`, `OG_CONTENT_TYPE`, `ReviewOgCardProps` (Task 1); `fetchCoverAsDataUrl` (Task 2); `ReviewOgCard` (Task 3); `loadOgFonts` (Task 4); the existing `getBookPageData`.
- Produces: the route itself.

`getBookPageData(bookId)` returns `BookPageData` (see `src/types/book-page.ts`) with `book`, `edition`, `aggregatedRating: AggregatedCawpileRating | null`, and `totalRatingCount`. `revalidate` is 60 here to match the page's own ISR window, since the aggregate moves as ratings come in.

- [ ] **Step 1: Write the implementation**

Create `src/app/b/[bookId]/opengraph-image.tsx`:

```tsx
import { ImageResponse } from 'next/og';
import { getBookPageData } from '@/lib/db/getBookPageData';
import ReviewOgCard from '@/components/share/ReviewOgCard';
import {
  OG_CARD_SIZE,
  OG_CONTENT_TYPE,
  ReviewOgCardProps,
  buildBookCardProps,
} from '@/lib/og/cardData';
import { fetchCoverAsDataUrl } from '@/lib/og/fetchCover';
import { loadOgFonts } from '@/lib/og/fonts';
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
  facets: [],
  footer: null,
  hasRating: false,
};

export default async function Image({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params;
  const data = await getBookPageData(bookId);
  const fonts = await loadOgFonts();

  if (!data) {
    return new ImageResponse(<ReviewOgCard {...NOT_FOUND_PROPS} />, { ...size, fonts });
  }

  const coverDataUrl = await fetchCoverAsDataUrl(getCoverImageUrl(data.edition));

  const props = buildBookCardProps({
    title: data.book.title,
    authors: data.book.authors,
    bookType: (data.book.bookType || 'FICTION') as BookType,
    aggregatedRating: data.aggregatedRating,
    totalRatingCount: data.totalRatingCount,
    coverDataUrl,
  });

  return new ImageResponse(<ReviewOgCard {...props} />, { ...size, fonts });
}
```

- [ ] **Step 2: Verify it type-checks and lints**

Run: `npx tsc --noEmit && npx eslint src/app/b`
Expected: no errors.

- [ ] **Step 3: Render the image and look at it**

With `npm run dev` running:

```bash
BOOK=$(npx tsx -e "import p from './src/lib/prisma'; p.book.findFirst({select:{id:true}}).then(r=>{console.log(r?.id ?? 'NONE');process.exit(0)})")
curl -s -o /tmp/og-book.png -w '%{http_code} %{content_type} %{size_download}\n' \
  "http://localhost:3000/b/$BOOK/opengraph-image"
file /tmp/og-book.png
```

Expected: `200 image/png`, `PNG image data, 1200 x 630`.

- [ ] **Step 4: Inspect the rendered card**

Open `/tmp/og-book.png` and confirm the footer reads `average of N ratings on 📖 cawpile.org`. If you can find a book with no ratings, check that one too — it should show "Not yet rated" instead of the letter row rather than a row of dashes.

- [ ] **Step 5: Commit**

```bash
git add src/app/b/\[bookId\]/opengraph-image.tsx
git commit -m "feat(books): add OG image route for public book pages"
```

---

### Task 7: Metadata wiring and indexability

The routes above produce images, but nothing yet tells a crawler to use them on the share page, and the book page still advertises the raw cover.

**Files:**
- Modify: `src/app/share/reviews/[shareToken]/page.tsx:33`, `:45` (the `generateMetadata` return objects)
- Modify: `src/app/b/[bookId]/page.tsx:49`, `:51-55`

**Interfaces:**
- Consumes: nothing. The `opengraph-image.tsx` files are wired up by Next's file convention, not by import.
- Produces: nothing.

The critical detail: **metadata-defined images and file-convention images are both emitted**, and crawlers take the first `og:image` tag. Leaving the manual cover in `openGraph.images` on the book page would let the bare cover beat the card. It must be removed, not merely supplemented.

- [ ] **Step 1: Update the share review page metadata**

In `src/app/share/reviews/[shareToken]/page.tsx`, the not-found branch keeps `robots: 'noindex, nofollow'` unchanged. Replace the found-branch return with:

```ts
  return {
    title: `${bookTitle} - Review | Cawpile`,
    description: reviewText
      ? reviewText.substring(0, 160)
      : `CAWPILE rating for ${bookTitle}`,
    robots: 'index, follow',
    openGraph: {
      title: `${bookTitle} - Review`,
      description: reviewText
        ? reviewText.substring(0, 160)
        : `CAWPILE rating for ${bookTitle}`,
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
    },
  }
```

Do **not** add `openGraph.images` — `opengraph-image.tsx` supplies it.

Note this file uses no semicolons on the existing return statements; match the surrounding style rather than the global preference.

- [ ] **Step 2: Update the book page metadata**

In `src/app/b/[bookId]/page.tsx`, delete line 49:

```ts
      ...(coverImageUrl ? { images: [{ url: coverImageUrl }] } : {}),
```

and change the `twitter` block to drop the cover condition:

```ts
    twitter: {
      card: 'summary_large_image',
      title: `${title} by ${authors} | Cawpile`,
      description,
    },
```

`coverImageUrl` is now unused in `generateMetadata` — remove the `const coverImageUrl = getCoverImageUrl(data.edition);` line and the `getCoverImageUrl` import **only if** nothing else in the file uses them. Check first: `grep -n "coverImageUrl\|getCoverImageUrl" src/app/b/\[bookId\]/page.tsx`.

- [ ] **Step 3: Verify the rendered tags**

With `npm run dev` running:

```bash
curl -s "http://localhost:3000/share/reviews/$TOKEN" | grep -oE '<meta[^>]*(og:image|twitter:card|robots)[^>]*>'
curl -s "http://localhost:3000/b/$BOOK" | grep -oE '<meta[^>]*og:image[^>]*>'
```

Expected on the share page: exactly one `og:image` pointing at `/share/reviews/<token>/opengraph-image`, `twitter:card` of `summary_large_image`, and `robots` of `index, follow`.
Expected on the book page: exactly one `og:image`, pointing at the `opengraph-image` route — **not** at `books.google.com` or an S3 URL. Two `og:image` tags means Step 2 missed the manual entry.

- [ ] **Step 4: Commit**

```bash
git add src/app/share/reviews/\[shareToken\]/page.tsx src/app/b/\[bookId\]/page.tsx
git commit -m "feat(share): wire OG cards into metadata and index shared reviews"
```

---

### Task 8: Full verification

Project rule: a change is not done until lint, type-check, tests, and build all pass.

- [ ] **Step 1: Lint**

Run: `npm run lint`
Expected: no errors. This cascades into `services/video-gen`, which this change does not touch.

- [ ] **Step 2: Type-check**

Run: `npm run type-check`
Expected: no errors.

- [ ] **Step 3: Full test suite**

Run: `npm run test`
Expected: all suites pass, including the three new ones (43 new tests total).

- [ ] **Step 4: Production build**

Run: `npm run build`
Expected: build succeeds. In the route list, confirm both `/share/reviews/[shareToken]/opengraph-image` and `/b/[bookId]/opengraph-image` appear.

This step matters more than usual: it is the only check that the `new URL(..., import.meta.url)` font loading survives a Turbopack production build. If the build fails on the font import, apply the fallback documented in Task 4 Step 4.

- [ ] **Step 5: Verify the unfurl end to end**

Paste a real share URL into a Slack DM to yourself and confirm the card renders. Slack caches unfurls per URL — if you have shared that URL before, append `?v=2` to bust the cache.

- [ ] **Step 6: Commit any fixes**

Only if Steps 1–5 required changes:

```bash
git add -A
git commit -m "fix(og): address verification findings"
```

---

## Notes for the reviewer

- **Out of scope, deliberately:** `robots.ts` and `sitemap.ts` (neither exists in the app; Chad excluded them explicitly), public profile previews, review text inside the image, and any change to the existing 1080×1920 `ReviewImageTemplate` story-image flow.
- **The indexability change is intentional and load-bearing.** Shared reviews go from `noindex, nofollow` to `index, follow` on the found branch. The rationale is in the spec: `getBookPageData` already exposes the same review text, reviewer, and share token on `/b/[bookId]`, which is indexed, so the noindex was protecting nothing.
