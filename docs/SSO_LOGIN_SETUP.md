# Valopankki SSO Login Setup Guide

This document describes how to configure OIDC single sign-on (SSO) login for Valopankki using Tunnus identity provider.

## Overview

Valopankki now includes an SSO login button that authenticates users via OIDC (OpenID Connect) using the Tunnus identity provider. The implementation uses:

- **OAuth 2.0 with PKCE** for security
- **Authorization Code Flow** for SPAs
- **Relay endpoints** at `/oauth/authorize` and `/oauth/token` to communicate with Tunnus
- **Callback handler** at `/auth/callback` to process the authorization response

## Configuration Steps

### 1. Register OAuth Client in Tunnus

Log in to your Tunnus instance and create a new OAuth 2.0 client with these settings:

**General Settings:**

- **Client Name:** Valopankki
- **Client Type:** Public (SPA, no client secret required due to PKCE)
- **Client ID:** `valopankki` (or your custom value)

**OAuth & OIDC:**

- **Response Types:** `code` (Authorization Code Flow)
- **Grant Types:**
  - `authorization_code`
  - `refresh_token` (optional)
- **PKCE:** Required (S256 method)
- **Token Endpoint Auth:** `none` (public client)

**Redirect URIs (must match BASE_URL in .env):**

- Local development: `http://localhost:4173/auth/callback`
- Staging: `https://valopankki-staging.riihimaenseurakunta.fi/auth/callback`
- Production: `https://valopankki.riihimaenseurakunta.fi/auth/callback`

**Scopes:** Select these as allowed scopes:

- `openid` (required for OIDC)
- `profile` (name, picture, etc.)
- `email` (email address; optional, since an account may have none. Valopankki stores no address for such an account)
- `groups` (the Valopankki rights claims, `valopankki-*`; Valopankki reads the user's rights from these)

**Token Settings:**

- Access Token Lifetime: 3600 seconds (1 hour) - recommended
- Refresh Token Lifetime: 2592000 seconds (30 days) - optional
- Token Type: JWT

### 2. Update Environment Variables

Set these variables in your `.env` file:

```bash
# OIDC Configuration
OIDC_ISSUER=https://tunnus.riihimaenseurakunta.fi
OIDC_CLIENT_ID=valopankki

# Public base URL (for OAuth callback construction)
# Local development:
BASE_URL=http://localhost:4173

# Production:
BASE_URL=https://valopankki.riihimaenseurakunta.fi
```

**Important:** `BASE_URL` must exactly match one of your registered redirect URIs in Tunnus.

### 3. Verify Configuration

The redirect URI will be automatically constructed as:

```
{BASE_URL}/auth/callback
```

Verify this matches what you registered in Tunnus OIDC.

## How It Works

### Login Flow

1. User clicks **SSO** button on login page
2. Browser redirects to `/oauth/authorize` with PKCE parameters
3. `/oauth/authorize` relays to `{OIDC_ISSUER}/auth`
4. User authenticates at Tunnus
5. Tunnus redirects back to `/auth/callback` with authorization code
6. `/auth/callback` exchanges code for tokens (the API calls Tunnus's token endpoint)
7. The API keeps the tokens in a server-side session and sets an httpOnly `session_token` cookie
8. User is redirected to main application

### Technical Details

**PKCE (Proof Key for Code Exchange):**

- Prevents authorization code interception attacks
- Code verifier (256-bit random) is generated client-side
- Code challenge (SHA-256 hash) is sent to authorization server
- Code verifier is sent back during token exchange

**Session Storage:**

- The tokens never reach the browser. They are kept in the API's `oidc_sessions` table
- The browser holds only the `session_token` cookie: HttpOnly, SameSite=Lax, Secure in production, 24 hours
- The API answers 401 once the session has expired, and the web app then shows sign-in
- Rights come from the session's `groups` claim, evaluated per request for the active parish
- Requests may instead carry `Authorization: Bearer {token}`; such a request is authenticated by that token alone
- State-changing requests that use the cookie must send the `X-Parish-Slug` header (the web client always does); otherwise the API answers 403 `CSRF_HEADER_REQUIRED`

**Logout:**

- Deletes the server-side session and clears the `session_token` cookie
- Redirects to login page
- Note: Tunnus session remains active (SSO across apps)

## API Integration

### Backend Routes

**GET `/oauth/authorize`** (Relay to Tunnus)

- Accepts OAuth authorization parameters (client_id, response_type, redirect_uri, scope, etc.)
- Automatically adds `resource=/mcp` parameter
- Redirects to `{OIDC_ISSUER}/auth`

**POST `/oauth/token`** (Relay to Tunnus)

- Accepts authorization code, code verifier, redirect_uri
- Automatically adds `resource=/mcp` parameter
- Returns access token and expiration

**GET `/.well-known/oauth-authorization-server`**

- Publishes OAuth 2.0 and OIDC server metadata
- Clients can auto-discover authorization/token endpoints

**GET `/.well-known/oauth-protected-resource`**

- Publishes MCP resource metadata
- Used for OAuth protected resource discovery

### Web Frontend

**Components:**

- `LoginPage.tsx` - Login page with SSO button
- `OAuthCallback.tsx` - Handles callback after OIDC auth
- `Header.tsx` - Logout button in navigation

**Auth Module** (`auth.ts`):

- `initiateOidcLogin()` - Start OIDC login flow
- `handleOAuthCallback()` - Process authorization code
- `getAccessToken()` - Retrieve current access token
- `isAuthenticated()` - Check if user is logged in
- `logout()` - Clear token and redirect to login

**API Integration** (`api.ts`):

- Every call goes through `apiFetch`, which sends the session cookie with the request
- A 401 response dispatches `valopankki:signed-out`, and the app shows the login page

## Callback URL Reference

### Development Environment

```
Redirect URI: http://localhost:4173/auth/callback
Full URL with parameters example:
http://localhost:4173/auth/callback?code=abc123...&state=xyz789...
```

### Production Environment

```
Redirect URI: https://valopankki.riihimaenseurakunta.fi/auth/callback
Full URL with parameters example:
https://valopankki.riihimaenseurakunta.fi/auth/callback?code=abc123...&state=xyz789...
```

## Troubleshooting

### "Invalid redirect_uri" Error

**Cause:** Redirect URI doesn't match registered URI in Tunnus
**Solution:**

1. Verify `BASE_URL` env var is set correctly
2. Check it matches exactly (including protocol and port) in Tunnus OIDC settings
3. Redeploy and clear browser cache

### "PKCE code verifier not found" Error

**Cause:** The `oauth_code_verifier` cookie was blocked, expired or cleared before the callback
**Solution:**

1. Check browser privacy settings allow cookies from this site
2. Clear browser cookies and try again
3. Try a different browser

### Token Exchange Fails

**Cause:** May be network/firewall issue or token endpoint misconfiguration
**Solution:**

1. Verify `OIDC_ISSUER` is correct
2. Check server can reach Tunnus token endpoint
3. Verify client credentials (if using confidential client)
4. Check server logs for relay errors

### Access Token Not Sent to API

**Cause:** The session cookie may have expired, or the browser may not be sending it
**Solution:**

1. Check browser console for auth errors
2. Sign in again
3. Verify API calls include the `session_token` cookie (`credentials: 'include'`)

## Development vs Production

### Development Setup

```bash
# Start web frontend on localhost:4173
cd packages/web
npm run dev

# Start API on localhost:3000 (in another terminal)
cd packages/api
npm run dev

# .env should contain:
OIDC_ISSUER=https://tunnus.riihimaenseurakunta.fi
OIDC_CLIENT_ID=valopankki
BASE_URL=http://localhost:4173
```

### Production Deployment

```bash
# Build web frontend
npm run build

# .env should contain:
OIDC_ISSUER=https://tunnus.riihimaenseurakunta.fi
OIDC_CLIENT_ID=valopankki
BASE_URL=https://valopankki.riihimaenseurakunta.fi
PORT=3000
HOST=0.0.0.0
```

## Test Sign-ins (Development and Test Only)

The API accepts `mock:` bearer tokens, used by the automated tests and by local API tooling, only when both conditions hold:

- `AUTH_TEST_TOKENS=true`
- `NODE_ENV` is exactly `development` or `test` (an unset `NODE_ENV` does not count)

With either condition missing, a `mock:` token is rejected with 401 before any call to Tunnus. The API refuses to start when `AUTH_TEST_TOKENS=true` is set with any other `NODE_ENV`. The web app has no test sign-in: it always uses Tunnus.

The API's own test suite sets `AUTH_TEST_TOKENS=true` in `packages/api/vitest.config.ts`.

## Security Considerations

1. **PKCE is required** for public clients to prevent authorization code interception
2. **Access tokens are short-lived** (default 1 hour) to limit exposure window
3. **Tokens stay on the server.** The browser holds only an httpOnly session cookie, which page scripts cannot read
4. **CORS is configured** to allow cross-origin requests from web frontend
5. **Bearer tokens in Authorization header** are sent over HTTPS in production
6. **State parameter** prevents CSRF attacks during authorization

## References

- [RFC 6234: OAuth 2.0 Authorization Framework](https://tools.ietf.org/html/rfc6234)
- [RFC 7636: Proof Key for Public Clients (PKCE)](https://tools.ietf.org/html/rfc7636)
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)
- [Tunnus Documentation](https://github.com/jsilvanus/tunnus)
