/**
 * Base path the app is served under, without trailing slash (e.g. '/valopankki' or '').
 *
 * Read at runtime from the <base href> element that the API injects into index.html
 * when DOMAIN_PATH is set. The same build therefore works at the root and under a
 * subpath, so no build-time base is needed.
 */
export function getBasePath(): string {
  if (typeof document === 'undefined') return '';
  const href = document.querySelector('base')?.getAttribute('href') ?? '/';
  let pathname = '/';
  try {
    pathname = new URL(href, window.location.origin).pathname;
  } catch {
    pathname = '/';
  }
  return pathname === '/' ? '' : pathname.replace(/\/+$/, '');
}

/**
 * Prefix an app-relative path with the runtime base path.
 */
export function withBasePath(path: string): string {
  const base = getBasePath();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}` || '/';
}
