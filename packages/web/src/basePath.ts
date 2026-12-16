/**
 * Base path the app is served under, without trailing slash (e.g. '/valopankki' or '').
 *
 * Read at runtime from the <base href> element injected by the API. Fall back to Vite's
 * build-time base so the same build works at the root and under a subpath.
 */
export function getBasePath(): string {
  if (typeof document !== 'undefined') {
    const href = document.querySelector('base')?.getAttribute('href');
    if (href) {
      try {
        const pathname = new URL(href, window.location.origin).pathname;
        return pathname === '/' ? '' : pathname.replace(/\/+$/, '');
      } catch {
        // Continue to the build-time fallback.
      }
    }
  }

  const base = import.meta.env.BASE_URL || '/';
  if (base === '/' || base === './' || base === '.') {
    return '';
  }
  return base.replace(/\/+$/, '');
}

/** Prefix an app-relative path with the configured base path. */
export function withBasePath(path: string): string {
  const base = getBasePath();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}` || '/';
}
