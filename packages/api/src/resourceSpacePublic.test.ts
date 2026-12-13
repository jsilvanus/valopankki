import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResourceSpaceAccessError, ResourceSpaceClient } from './services/resourceSpace.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ResourceSpace anonymous (public) access', () => {
  it('reports a browser check instead of returning silently empty results', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('<script>document.cookie = "browser_check_cookie=abc";</script>', {
            status: 200,
          }),
      ),
    );
    const client = new ResourceSpaceClient(new URL('https://rs.example.org/'), 'public');
    await expect(client.searchCollection('1', 'kirkko')).rejects.toBeInstanceOf(
      ResourceSpaceAccessError,
    );
  });

  it('returns resources from a normal search page when no browser check is served', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (input: RequestInfo | URL) =>
          new Response(
            String(input).includes('do_search')
              ? '{"error":"Invalid signature"}'
              : '<a href="pages/view.php?ref=42">x</a>',
            { status: 200, headers: { 'content-type': 'text/html' } },
          ),
      ),
    );
    const client = new ResourceSpaceClient(new URL('https://rs.example.org/'), 'public');
    const resources = await client.searchCollection('1', 'kirkko');
    expect(resources.map((r) => r.ref)).toEqual(['42']);
  });
});
