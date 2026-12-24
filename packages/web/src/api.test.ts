import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, deleteAsset, fetchOriginalDownloadUrl, SIGNED_OUT_EVENT } from './api.js';

describe('apiFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubResponse(status: number) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status })),
    );
  }

  it('dispatches the signed-out event when the API answers 401', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    stubResponse(401);
    const received: Event[] = [];
    target.addEventListener(SIGNED_OUT_EVENT, (event) => received.push(event));

    const res = await apiFetch('/api/v1/assets');

    expect(res.status).toBe(401);
    expect(received).toHaveLength(1);
  });

  it('does not dispatch the event for other answers, and sends the session cookie', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    stubResponse(403);
    const received: Event[] = [];
    target.addEventListener(SIGNED_OUT_EVENT, (event) => received.push(event));

    const res = await apiFetch('/api/v1/assets');

    expect(res.status).toBe(403);
    expect(received).toHaveLength(0);
    const fetchMock = vi.mocked(globalThis.fetch);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ credentials: 'include' });
  });
});

describe('fetchOriginalDownloadUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const listAsset = {
    id: 'a1',
    title: 'Kuva',
    format: 'jpeg',
    previewUrl: '/api/v1/assets/a1/preview',
  } as unknown as Parameters<typeof fetchOriginalDownloadUrl>[0];

  it('asks the detail for the original and never returns the thumbnail', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ originalDownloadUrl: 'https://s3.example/master.jpg' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );

    const url = await fetchOriginalDownloadUrl(listAsset);

    expect(url).toBe('https://s3.example/master.jpg');
    expect(url).not.toContain('preview');
  });

  it('returns nothing when the original cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 404 })),
    );

    const url = await fetchOriginalDownloadUrl(listAsset);

    expect(url).toBeUndefined();
  });
});

describe('deleteAsset', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a refused delete throws and does not report success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 403 })),
    );
    await expect(deleteAsset('some-asset')).rejects.toThrow('403');
  });

  it('a delete the server does not know (404) is removed from the page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 404 })),
    );
    await expect(deleteAsset('local-only-asset')).resolves.toBe(true);
  });
});
