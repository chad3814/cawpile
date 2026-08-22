# Review share preview (OG image) — design

**Date:** 2026-08-22
**Branch:** `feat/review-share-preview` (worktree not yet created)

## Goal

When a Cawpile link is shared — Slack, Discord, iMessage, Twitter/X — show a rich
preview card instead of a bare title, so the reader sees the book and the CAWPILE
scores without clicking through:

```
┌────────────────────────────────────────────────────────┐
│  ┌────────┐   The Fifth Season          ★★★★★          │
│  │        │   N. K. Jemisin                            │
│  │ cover  │                                            │
│  │        │    C    A    W    P    I    L    E         │
│  │        │   10   10   10   10    9    —   10         │
│  └────────┘                                            │
│  review by chad3814 on  📖 cawpile.org                 │
└────────────────────────────────────────────────────────┘
```

Two pages get the card:

- `/share/reviews/[shareToken]` — one person's review, footer credits the reviewer.
- `/b/[bookId]` — the community aggregate, footer credits the rating count.

## Background

- `/share/reviews/[shareToken]/page.tsx` has a `generateMetadata` but emits **no
  `openGraph` block at all**, so link unfurls currently show only title + description.
- `/b/[bookId]/page.tsx` does emit `openGraph`, with the raw cover image as `og:image`
  (`src/app/b/[bookId]/page.tsx:49`). That unfurls as a tall, cropped book cover with
  no scores.
- `ReviewImageTemplate.tsx` already generates a shareable image, but at 1080×1920 for
  Instagram Stories / TikTok, rendered **client-side** via `html-to-image`. Link
  unfurls need a 1.91:1 image fetched **server-side** by a crawler that runs no
  JavaScript, so that component cannot be reused.
- Both CAWPILE facet sets spell the same acronym, so one letter row serves both:
  fiction is Characters / Atmosphere / Writing / Plot / Intrigue / Logic / Enjoyment;
  non-fiction is Credibility / Authenticity / Writing / Personal Impact / Intrigue /
  Logic / Enjoyment.

## Decisions (from brainstorming)

1. Scope is shared review links **and** public book pages. Public profiles
   (`/u/[username]`) are out — they need a different card shape.
2. The brand mark is the existing `public/book-icon.svg` inlined next to
   "cawpile.org" text. No new wordmark asset.
3. A skipped (`null`) facet renders as `—` under its letter. Attribution falls back
   `User.username` → `User.name` → `"a reader"`.
4. Share review pages become **indexable** (see below).

## Indexability change

`src/app/share/reviews/[shareToken]/page.tsx` currently returns
`robots: 'noindex, nofollow'` on **both** branches — lines 33 and 45. Every other
public page in the app uses "noindex when the content is missing, `index, follow`
when it is found": `/b/[bookId]`, `/u/[username]`, `/a/[authorName]`,
`/books/[section]`. The share page is the sole exception.

The noindex also protects less than it looks like it does. `getBookPageData` selects
`shareToken`, `user.username`, `review`, the full rating, and `finishDate` for every
shared review and renders them on `/b/[bookId]`, which **is** `index, follow`. The
review content and its share token are therefore already crawlable for reviews that
appear on the book page; the share page simply is not the URL that ranks for them.

**Correction (added in final review):** the original version of this section stopped
there and concluded "removing the noindex changes which URL search engines surface,
not what is exposed." That overstates it — four things are newly exposed to indexing
that `/b/[bookId]` never surfaces:

1. **Book club name** — free text, rendered at
   `src/components/share/PublicReviewDisplay.tsx:192` when `showBookClubs` is on.
   `getBookPageData` never selects it.
2. **Readathon name** — same file, `:204`, gated on `showReadathons`. Also never
   selected by `getBookPageData`.
3. **Start date** — same file, `:172-190`, gated on `showDates`. `getBookPageData`
   selects only `finishDate` (`src/lib/db/getBookPageData.ts:100,126`), never
   `startDate`.
4. **Reviews the book page never lists at all.** Its query requires
   `status: 'COMPLETED'` and a non-null rating (`getBookPageData.ts:88-91`) and caps
   results at `REVIEW_LIMIT = 100` (`:17,97`). A book with more than 100 shared
   reviews hides everything past rank 100 from `/b/[bookId]`; a user who un-completes
   a book or deletes their rating after sharing keeps a live, now-indexable share
   page that appears on the book page nowhere.

The three metadata fields (1–3) are each behind their own existing per-share toggle —
`showDates`, `showBookClubs`, `showReadathons` — which is why exposing them here is
judged acceptable: a user who has already chosen to publish that field is the only
one affected, and it is opt-in, not a default. Category 4 is a genuine widening of
what the site indexes, not just of which URL ranks for it, and is accepted as the
cost of a simple, uniform robots rule rather than a per-condition one.

**Change:** the found branch returns `robots: 'index, follow'`. The not-found branch
keeps `noindex, nofollow`, matching the other four pages.

## Approach (chosen: A)

Use Next's colocated `opengraph-image.tsx` file convention, rendering through
`ImageResponse` from `next/og` (bundled with Next 16.2.6 — no new dependency).

Next injects the `og:image` URL, `og:image:width`, `og:image:height`, and
`og:image:type` tags automatically, and reuses the same image for `twitter:image`
when no `twitter-image` file exists. That removes a whole class of bug — hand-built
absolute image URLs that break between preview and production deploys.

Rejected alternatives:

- **B — a hand-rolled `/api/og` route plus manual `openGraph.images` entries.** Same
  rendering work, but the absolute URL must be constructed by hand from an env var
  in two `generateMetadata` functions.
- **C — pre-render a PNG to S3 on review save.** Adds a write path, a storage
  lifecycle, and a staleness problem (the book-page aggregate changes as new ratings
  land) to avoid a render that takes tens of milliseconds and is CDN-cached anyway.

### About Satori

`ImageResponse` is Next's re-export of `@vercel/og`, which layers **Satori** (JSX +
CSS → SVG) over resvg (SVG → PNG). Satori is not a browser and implements a subset of
CSS. Three consequences drive the implementation below:

- **Flexbox only.** No grid, no floats. Every multi-child element needs an explicit
  `display: 'flex'`.
- **Inline styles only.** No stylesheets, so no Tailwind classes.
- **No system fonts.** Every glyph must come from font data passed in, which is why
  bold needs a vendored file and why stars are SVG rather than the ⭐ emoji.

## Changes

### 1. `src/lib/og/cardData.ts` — pure prop mappers

Two functions producing the same `ReviewOgCardProps` shape, so the card component
stays ignorant of where its data came from:

```ts
interface ReviewOgCardProps {
  title: string;
  authors: string;          // pre-joined, pre-truncated
  coverDataUrl: string | null;
  stars: number;            // 0–5
  facets: { letter: string; score: number | null }[];  // always length 7
  footer: string;           // "review by chad3814" | "average of 12 ratings"
  hasRating: boolean;
}
```

- `buildReviewCardProps(sharedReview)` — footer is
  `review by ${username ?? name ?? 'a reader'}`.
- `buildBookCardProps(bookPageData)` — footer is
  `average of ${totalRatingCount} rating${totalRatingCount === 1 ? '' : 's'}`.
  When `aggregatedRating` is null, `hasRating` is false.

Both derive letters from `getFacetConfig(bookType)` via `name.charAt(0)` — the same
derivation `PublicCawpileFacetDisplay` uses — so the row stays correct if facet names
ever change. Stars come from the existing `convertToStars(average)`.

Title truncates at 60 characters, authors at 50, both with an ellipsis. Truncation is
done in JS rather than with CSS line clamping so it is deterministic and unit
testable.

### 2. `src/lib/og/fetchCover.ts` — cover fetching

If Satori is handed `<img src={remoteUrl}>` and that fetch hangs or 404s, the entire
`ImageResponse` throws and the unfurl breaks. So the cover is fetched up front and
passed in as a data URL:

```ts
async function fetchCoverAsDataUrl(url: string | undefined | null): Promise<string | null>
```

- Returns `null` immediately for a null/undefined/empty URL. (`getCoverImageUrl`
  returns `string | undefined`, so the parameter accepts both.)
- `fetch(url, { signal: AbortSignal.timeout(3000) })`.
- Returns `null` unless the response is ok **and** `content-type` starts with
  `image/`.
- Returns `null` if the body exceeds 2 MB.
- Catches everything and returns `null` — a missing cover degrades to a placeholder
  block, it never breaks the card.

Cover URL resolution reuses the existing `getCoverImageUrl(edition)`. Every field on
its `EditionWithProviders` interface is optional, so both call sites type-check, but
the share-review OG query must include all four provider relations (`hardcoverBook`,
`googleBook`, `ibdbBook`, `amazonBook`) to get the full fallback chain — the page's
own query includes only `googleBook` and `amazonBook`.

### 3. `src/lib/og/fonts.ts` — font loading

`@vercel/og` bundles only `Geist-Regular.ttf`. It matches the app font (the layout
loads Geist via `next/font/google`), but there is no bold, so a `fontWeight: 700`
title would silently render at regular weight.

Vendor `Geist-Bold.ttf` at `src/lib/og/fonts/Geist-Bold.ttf` and load it with the
Next-documented pattern, which lets the bundler trace the asset into the deployment:

```ts
const bold = await fetch(new URL('./fonts/Geist-Bold.ttf', import.meta.url))
  .then((res) => res.arrayBuffer());
```

Not `path.join(process.cwd(), …)`, which is not reliably traced on Vercel. Satori
cannot read `.woff2`, so reusing the `next/font` cache is not an option; the `.ttf`
(~100 KB) is committed.

### 4. `src/components/share/ReviewOgCard.tsx` — the card

1200×630, flex-only, inline styles, reusing `src/lib/image/imageTheme.ts` so the card
matches the existing story image: `BG_COLOR` (slate-900) background, `TEXT_COLOR`,
`TEXT_MUTED_COLOR`, `BORDER_COLOR`, and `getScoreColor(value)` for each facet number.

- 48 px padding; cover 260×390 (2:3) on the left, `objectFit: 'cover'`, rounded, with
  a "No cover" placeholder block when `coverDataUrl` is null.
- Right column: title 56 px bold, authors 30 px muted, then the star row.
- Stars are five inline SVG paths, 36 px — filled with `ACCENT_COLOR`, unfilled with
  `BORDER_COLOR`. SVG rather than ⭐ so no emoji font is needed.
- Facet row: seven equal-width flex cells, letter 40 px bold in `TEXT_COLOR`, score
  34 px bold in `getScoreColor(score)`, or `—` in `TEXT_MUTED_COLOR` when null.
- When `hasRating` is false, the star row and facet row are replaced by "Not yet
  rated" in muted text.
- Footer: 22 px muted text, the `book-icon.svg` path inlined as JSX at 28 px, then
  "cawpile.org" in `ACCENT_COLOR`.

It is a plain function returning divs, so it can be unit tested with RTL.

### 5. `src/app/share/reviews/[shareToken]/opengraph-image.tsx`

Exports `alt`, `size = { width: 1200, height: 630 }`,
`contentType = 'image/png'`, and `revalidate = 3600`. Loads the shared review with
the same Prisma query the page uses plus `cawpileRating` and `user`, maps it through
`buildReviewCardProps`, fetches the cover, and returns
`new ImageResponse(<ReviewOgCard {...props} />, { ...size, fonts })`.

For a missing `shareToken`, renders a plain branded fallback card rather than
throwing.

### 6. `src/app/b/[bookId]/opengraph-image.tsx`

Same shape, `revalidate = 60` to match the page's ISR window, sourcing from the
cached `getBookPageData(bookId)` and `buildBookCardProps`.

### 7. Metadata edits

**`src/app/share/reviews/[shareToken]/page.tsx`** — currently has no `openGraph` at
all. Add `openGraph` (title, description, `type: 'article'`, url) and
`twitter: { card: 'summary_large_image' }`. Flip the found branch to
`robots: 'index, follow'`. Do **not** add `openGraph.images`; the file convention
supplies it.

**`src/app/b/[bookId]/page.tsx`** — **remove** the existing
`...(coverImageUrl ? { images: [{ url: coverImageUrl }] } : {})` from `openGraph`
(line 49). Metadata-defined images and file-convention images are both emitted, and
crawlers take the first `og:image` tag — leaving the manual cover in place would let
it win over the card. Make `twitter.card` unconditionally
`'summary_large_image'` instead of conditioning it on the cover.

## Testing

New feature, so unit tests are required (project rule).

- **`cardData`:** facet order is C-A-W-P-I-L-E for both `FICTION` and `NONFICTION`;
  `null` facet maps to a null score; username → name → `"a reader"` fallback chain;
  star count from average; singular vs plural "rating"/"ratings"; `hasRating` false
  when `aggregatedRating` is null; title and author truncation at the boundary.
- **`fetchCover`:** null URL, 200 with `image/jpeg`, 404, non-image content-type,
  over-size body, and a timeout — each returning a data URL or `null` as specified,
  and never throwing.
- **`ReviewOgCard`:** rendered with RTL, asserting the seven letters, the scores, the
  `—` for a skipped facet, the footer text, the "No cover" placeholder when the cover
  is null, and "Not yet rated" when `hasRating` is false.

The `ImageResponse` PNG output itself is not asserted on — the testable logic lives in
the mappers and the component, both of which are exercised directly.

## Out of scope (YAGNI)

- `robots.ts` and `sitemap.ts` — neither exists in the app today. Explicitly excluded.
- Public profile (`/u/[username]`) previews — a different card shape.
- Review text in the image. The card is cover + title + authors + stars + scores as
  drawn; the review snippet goes in `og:description` only.
- Changes to `ReviewImageTemplate.tsx` or the existing 1080×1920 story-image flow.
- Per-user theming or alternate card sizes.
