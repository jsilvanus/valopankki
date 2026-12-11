/**
 * Authentication utilities for OIDC SSO via Tunnus
 */

export interface AuthToken {
  accessToken: string;
  expiresAt: number;
}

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
  return `${baseUrl}/api/auth/authorize`;
}

/**
 * Initiate OIDC login flow by redirecting to /api/auth/authorize
 * This endpoint acts as a relay to Tunnus OIDC
 */
export async function initiateOidcLogin(clientId = 'valopankki'): Promise<void> {
  // Generate PKCE code challenge
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);

  // Store code verifier for later exchange
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem('oauth_code_verifier', codeVerifier);
    window.localStorage.setItem('oauth_state', generateState());
  }

  const redirectUri = getOAuthRedirectUri();
  const state = window.localStorage?.getItem('oauth_state') || generateState();

  // Build URL for /api/auth/authorize (which relays to Tunnus)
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
 * Exchange code for access token and store it in httpOnly cookie (server-side managed)
 */
export async function handleOAuthCallback(code: string, state: string): Promise<boolean> {
  try {
    const storedState = window.localStorage?.getItem('oauth_state');
    if (storedState !== state) {
      console.error('OAuth state mismatch');
      return false;
    }

    const redirectUri = getOAuthRedirectUri();

    // Exchange code for token via /api/auth/callback
    // The backend sets httpOnly session_token cookie automatically
    const response = await fetch('/api/auth/callback', {
      method: 'GET',
      credentials: 'include',
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      console.error('Token exchange failed:', error);
      return false;
    }

    // Clean up OAuth temp storage from localStorage
    if (typeof window !== 'undefined' && window.localStorage) {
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
 * Check if user is authenticated
 * Checks session by calling /api/auth/userinfo endpoint
 */
export async function isAuthenticated(): Promise<boolean> {
  try {
    const response = await fetch('/api/auth/userinfo', {
      method: 'GET',
      credentials: 'include',
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Logout: clear session and redirect to login
 */
export async function logout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch (error) {
    console.error('Logout failed:', error);
  }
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
