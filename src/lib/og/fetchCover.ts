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

    const contentLength = response.headers.get('content-length');
    if (contentLength !== null && Number(contentLength) > MAX_COVER_BYTES) return null;

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_COVER_BYTES) return null;

    const mimeType = contentType.split(';')[0].trim();
    return `data:${mimeType};base64,${Buffer.from(buffer).toString('base64')}`;
  } catch {
    return null;
  }
}
