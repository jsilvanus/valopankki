/**
 * Normalized base path without trailing slash (e.g. '/valopankki' or '').
 */
export function getBasePath(): string {
  const base = import.meta.env.BASE_URL || '/';
  return base === '/' ? '' : base.replace(/\/+$/, '');
}

/**
 * Prefix an app-relative path with the configured Vite base path.
 */
export function withBasePath(path: string): string {
  const base = getBasePath();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}` || '/';
}
