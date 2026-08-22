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
  average,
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
        fontFamily: 'Geist, "Noto Sans"',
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
              <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', marginTop: 26 }}>
                {average !== null ? (
                  <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'baseline', marginRight: 28 }}>
                    <div style={{ fontSize: 40, fontWeight: 700 }}>{average.toFixed(1)}</div>
                    <div style={{ fontSize: 24, color: TEXT_MUTED_COLOR, marginLeft: 4 }}>/10</div>
                  </div>
                ) : null}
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
          fontSize: 34,
          color: TEXT_MUTED_COLOR,
        }}
      >
        {footer ? <div>{`${footer} on`}</div> : null}
        <svg
          width={37}
          height={37}
          viewBox="0 0 24 24"
          fill="none"
          stroke={ACCENT_COLOR}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ marginLeft: footer ? 16 : 0, marginRight: 12 }}
        >
          <path d={BOOK_ICON_PATH} />
        </svg>
        <div style={{ color: ACCENT_COLOR, fontWeight: 700 }}>cawpile.org</div>
      </div>
    </div>
  );
}
