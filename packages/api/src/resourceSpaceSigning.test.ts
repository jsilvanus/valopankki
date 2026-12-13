import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildSignedApiUrl, doSearchParams } from './services/resourceSpace.js';

const base = new URL('https://rs.example.org/');

// The rule ResourceSpace applies (api/index.php + include/api_functions.php):
// sign = sha256(key + QUERY_STRING), where QUERY_STRING is the raw query as
// received, without the sign and authmode parameters.
function rsVerify(url: URL, key: string): boolean {
  const parts = url.search.slice(1).split('&');
  const sign = parts.find((p) => p.startsWith('sign='))?.slice('sign='.length) ?? '';
  const query = parts.filter((p) => !/^(sign|authmode)=/.test(p)).join('&');
  return createHash('sha256').update(`${key}${query}`).digest('hex') === sign;
}

describe('ResourceSpace request signing', () => {
  it('matches the documented example signature (do_search, search=cat)', () => {
    const key = 'bfab0581232784c7b04a5c9';
    const url = buildSignedApiUrl(
      base,
      [
        ['user', 'admin'],
        ['function', 'do_search'],
        ['search', 'cat'],
      ],
      key,
      'userkey',
    );
    const expected = createHash('sha256')
      .update(`${key}user=admin&function=do_search&search=cat`)
      .digest('hex');
    expect(url.pathname).toBe('/api/');
    expect(url.search).toBe(
      `?user=admin&function=do_search&search=cat&sign=${expected}&authmode=userkey`,
    );
  });

  it('signs exactly the bytes sent when values contain spaces and "!" (collection search)', () => {
    const url = buildSignedApiUrl(
      base,
      Object.entries(doSearchParams('!collection12 kirkko', 0, 24)),
      'secret-key',
      'userkey',
    );
    expect(rsVerify(url, 'secret-key')).toBe(true);
    // Form encoding, as PHP http_build_query produces: space is "+".
    expect(url.search).toContain('search=%21collection12+kirkko');
  });

  it('keeps empty parameters in the signed string (restypes=, size=)', () => {
    const url = buildSignedApiUrl(
      base,
      [
        ['user', 'u'],
        ['function', 'get_resource_path'],
        ['ref', '5'],
        ['size', ''],
      ],
      'k',
      'userkey',
    );
    expect(url.search).toContain('size=&sign=');
    expect(rsVerify(url, 'k')).toBe(true);
  });

  it('puts sign and authmode last, with authmode the final parameter', () => {
    const url = buildSignedApiUrl(
      base,
      [
        ['user', 'u'],
        ['function', 'get_user_collections'],
      ],
      'k',
      'sessionkey',
    );
    const names = url.search
      .slice(1)
      .split('&')
      .map((p) => p.split('=')[0]);
    expect(names.slice(-2)).toEqual(['sign', 'authmode']);
    expect(url.searchParams.get('authmode')).toBe('sessionkey');
  });

  it('keeps the api path under a sub-directory install', () => {
    const url = buildSignedApiUrl(
      new URL('https://example.org/rs/'),
      [['user', 'u']],
      'k',
      'userkey',
    );
    expect(url.pathname).toBe('/rs/api/');
  });
});

describe('ResourceSpace do_search parameters', () => {
  it('uses the documented fetchrows "offset,limit" form and no unknown names', () => {
    const params = doSearchParams('cat', 50, 25);
    expect(params.fetchrows).toBe('50,25');
    expect(params.sort).toBe('desc');
    expect(params).not.toHaveProperty('rows');
    expect(params).not.toHaveProperty('start');
    expect(params).not.toHaveProperty('fetch_field');
    expect(params).not.toHaveProperty('offset');
  });
});
