# OG card fonts

Fonts vendored here are loaded by `src/lib/og/fonts.ts` and passed explicitly
to Satori via `ImageResponse`. Satori cannot read WOFF/WOFF2, only TTF/OTF, so
every file below is a TTF pulled directly from Google Fonts' CSS2 endpoint
with a legacy `User-Agent` that forces the TTF response instead of WOFF2.

## Geist (`Geist-Regular.ttf`, `Geist-Bold.ttf`, `OFL.txt`)

Vendored from the [Geist font project](https://github.com/vercel/geist-font)
(SIL OFL 1.1). Covers Latin, Latin-1, curly quotes, dashes, the ellipsis, and
Russian Cyrillic (А-я). Primary family for the OG card — listed first in
`fontFamily` so it wins wherever it has the glyph.

## Noto Sans (`NotoSans-Regular.ttf`, `NotoSans-Bold.ttf`, `OFL-NotoSans.txt`)

Per-glyph fallback family for scripts Geist doesn't cover — Greek, Latin
Extended-B, extended Cyrillic, Devanagari, etc. (CJK is out of scope; Noto
Sans's base file doesn't include it either.) Licensed under SIL OFL 1.1.

Obtained with:

```bash
for W in 400:Regular 700:Bold; do
  N="${W%%:*}"; L="${W##*:}"
  URL=$(curl -sL "https://fonts.googleapis.com/css2?family=Noto+Sans:wght@${N}" \
    -H "User-Agent: Mozilla/4.0" | grep -oE 'https://[^)]*\.ttf' | head -1)
  curl -sL "$URL" -o "src/lib/og/fonts/NotoSans-${L}.ttf"
done
```

Each file is ~543-558 KB. Google's TTF endpoint ignores the CSS2 `subset=`
query parameter, so this always returns the full face — there is no way to
request a lighter subset through this endpoint, which is fine here since the
whole point is broad glyph coverage.

Verify the download actually produced font binaries (Google Fonts serves an
HTML error page on a bad request, not an HTTP error status):

```bash
file src/lib/og/fonts/NotoSans-Regular.ttf src/lib/og/fonts/NotoSans-Bold.ttf
# both should report: TrueType Font data
```

License text fetched from the authoritative Noto Fonts source:

```bash
curl -sL "https://raw.githubusercontent.com/google/fonts/main/ofl/notosans/OFL.txt" \
  -o src/lib/og/fonts/OFL-NotoSans.txt
```

## Adding these to a deployed route

`outputFileTracingIncludes` in `next.config.ts` must list `./src/lib/og/fonts/**`
for any route that calls `loadOgFonts()`, or the files won't be bundled into
the deployed function.
