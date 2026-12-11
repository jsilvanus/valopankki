/**
 * Authentication utilities for OIDC SSO via Tunnus
 */

export interface AuthToken {
  accessToken: string;
  expiresAt: number;
}

const STORAGE_KEY_TOKEN = 'valopankki_access_token';
const STORAGE_KEY_EXPIRES = 'valopankki_token_expires_at';

/**
 * Get the OAuth callback redirect URI
 * This is the full URL path where the OAuth provider will redirect after auth
 */
export function getOAuthRedirectUri(): string {
  const baseUrl = window.location.origin;
  return `${baseUrl}/auth/callback`;
}

/**
 * Get the OAuth authorize endpoint URL
 */
export function getOAuthAuthorizeUrl(clientId?: string): string {
  const baseUrl = window.location.origin;
  return `${baseUrl}/oauth/authorize`;
}

/**
 * Initiate OIDC login flow by redirecting to /oauth/authorize
 * This endpoint acts as a relay to Tunnus OIDC
 */
export function initiateOidcLogin(clientId = 'valopankki'): void {
  // Generate PKCE code challenge
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);

  // Store code verifier for later exchange
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem('oauth_code_verifier', codeVerifier);
    window.localStorage.setItem('oauth_state', generateState());
  }

  const redirectUri = getOAuthRedirectUri();
  const state = window.localStorage?.getItem('oauth_state') || generateState();

  // Build URL for /oauth/authorize (which relays to Tunnus)
  const authUrl = new URL(getOAuthAuthorizeUrl());
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', 'openid profile email');
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('state', state);

  // Redirect to our OAuth relay endpoint
  window.location.href = authUrl.toString();
}

/**
 * Handle OAuth callback with authorization code
 * Exchange code for access token and store it
 */
export async function handleOAuthCallback(code: string, state: string): Promise<boolean> {
  try {
    const storedState = window.localStorage?.getItem('oauth_state');
    if (storedState !== state) {
      console.error('OAuth state mismatch');
      return false;
    }

    const codeVerifier = window.localStorage?.getItem('oauth_code_verifier');
    if (!codeVerifier) {
      console.error('Code verifier not found');
      return false;
    }

    const redirectUri = getOAuthRedirectUri();

    // Exchange code for token via /oauth/token
    const response = await fetch('/oauth/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
        client_id: 'valopankki',
      }).toString(),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      console.error('Token exchange failed:', error);
      return false;
    }

    const data = await response.json();
    const accessToken = data.access_token;
    const expiresIn = data.expires_in || 3600;

    if (!accessToken) {
      console.error('No access token in response');
      return false;
    }

    // Store token and expiration
    const expiresAt = Date.now() + expiresIn * 1000;
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY_TOKEN, accessToken);
      window.localStorage.setItem(STORAGE_KEY_EXPIRES, String(expiresAt));
      // Clean up OAuth temp storage
      window.localStorage.removeItem('oauth_code_verifier');
      window.localStorage.removeItem('oauth_state');
    }

    return true;
  } catch (err) {
    console.error('OAuth callback handling failed:', err);
    return false;
  }
}

/**
 * Get stored access token (if still valid)
 */
export function getAccessToken(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }

  const token = window.localStorage.getItem(STORAGE_KEY_TOKEN);
  const expiresAt = window.localStorage.getItem(STORAGE_KEY_EXPIRES);

  if (!token || !expiresAt) {
    return null;
  }

  // Check if token has expired
  if (Date.now() > parseInt(expiresAt, 10)) {
    clearAuthToken();
    return null;
  }

  return token;
}

/**
 * Check if user is authenticated
 */
export function isAuthenticated(): boolean {
  return getAccessToken() !== null;
}

/**
 * Clear stored auth token
 */
export function clearAuthToken(): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(STORAGE_KEY_TOKEN);
    window.localStorage.removeItem(STORAGE_KEY_EXPIRES);
  }
}

/**
 * Logout: clear token and redirect to login
 */
export function logout(): void {
  clearAuthToken();
  window.location.href = '/';
}

// ============== PKCE Helpers ==============

function generateCodeVerifier(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64UrlEncode(array);
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

function base64UrlEncode(buffer: Uint8Array): string {
  return btoa(String.fromCharCode(...buffer))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

function generateState(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return base64UrlEncode(array);
}
