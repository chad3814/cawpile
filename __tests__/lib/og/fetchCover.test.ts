/**
 * @jest-environment node
 */
import { fetchCoverAsDataUrl } from '@/lib/og/fetchCover';

function imageResponse(bytes: Uint8Array, contentType = 'image/jpeg'): Response {
  return new Response(Buffer.from(bytes), { status: 200, headers: { 'content-type': contentType } });
}

function imageResponseWithContentLength(
  bytes: Uint8Array,
  contentLength: number,
  contentType = 'image/jpeg'
): Response {
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: { 'content-type': contentType, 'content-length': String(contentLength) },
  });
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

  test('returns null without reading the body when Content-Length exceeds the cap', async () => {
    const response = imageResponseWithContentLength(new Uint8Array([1]), 2 * 1024 * 1024 + 1);
    const arrayBufferSpy = jest.spyOn(response, 'arrayBuffer');
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(response);

    const result = await fetchCoverAsDataUrl('https://example.com/huge-declared.jpg');

    expect(result).toBeNull();
    expect(arrayBufferSpy).not.toHaveBeenCalled();
  });

  test('reads the body and succeeds when Content-Length is under the cap', async () => {
    const response = imageResponseWithContentLength(new Uint8Array([1, 2, 3]), 3);
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(response);

    const result = await fetchCoverAsDataUrl('https://example.com/small-declared.jpg');

    expect(result).toBe(`data:image/jpeg;base64,${Buffer.from([1, 2, 3]).toString('base64')}`);
  });

  test('falls back to the post-read check when Content-Length is absent', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(imageResponse(new Uint8Array(2 * 1024 * 1024 + 1)));

    const result = await fetchCoverAsDataUrl('https://example.com/huge-undeclared.jpg');

    expect(result).toBeNull();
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
