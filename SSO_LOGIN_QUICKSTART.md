# Valopankki SSO Login - Quick Start

## What Was Implemented

✅ **SSO Login Button** - "SSO" button on login page redirects to OIDC  
✅ **OAuth 2.0 with PKCE** - Secure authorization code flow  
✅ **Callback Handler** - Processes authorization response and exchanges code for token  
✅ **Token Management** - Automatic storage and expiration handling  
✅ **Logout Button** - Clears session and returns to login  
✅ **API Integration** - Bearer token automatically sent to API endpoints

## Files Added/Modified

### New Files

- `packages/web/src/auth.ts` - OIDC authentication utilities
- `packages/web/src/components/LoginPage.tsx` - SSO login page
- `packages/web/src/components/LoginPage.css` - Login page styling
- `packages/web/src/components/OAuthCallback.tsx` - OAuth callback handler
- `docs/SSO_LOGIN_SETUP.md` - Complete setup guide
- `OIDC_CONFIG_REFERENCE.md` - Quick reference for OIDC configuration

### Modified Files

- `packages/web/src/main.tsx` - Added routing for login/callback
- `packages/web/src/api.ts` - Integrated OIDC token support
- `packages/web/src/components/Header.tsx` - Added logout button
- `packages/web/src/styles.css` - Added logout button styling
- `.env.example` - Added OIDC configuration documentation

## Configuration Steps (5 minutes)

### 1. Set Environment Variable

```bash
# Add to .env file
BASE_URL=http://localhost:4173              # dev
BASE_URL=https://valopankki.example.fi     # prod
```

### 2. Register OAuth Client in Tunnus

In your Tunnus admin panel, create a new OAuth 2.0 client:

| Field        | Value                                                |
| ------------ | ---------------------------------------------------- |
| Client ID    | `valopankki`                                         |
| Client Type  | Public (SPA)                                         |
| Redirect URI | `http://localhost:4173/auth/callback` (dev)          |
| Redirect URI | `https://valopankki.example.fi/auth/callback` (prod) |
| Grant Types  | `authorization_code`                                 |
| PKCE         | Required (S256)                                      |
| Scopes       | `openid`, `profile`, `email`, `groups`               |

### 3. Done!

The SSO button is now ready to use.

## Callback URL

The OAuth callback URL is automatically constructed from your `BASE_URL`:

```
{BASE_URL}/auth/callback
```

**Examples:**

- **Dev:** `http://localhost:4173/auth/callback`
- **Prod:** `https://valopankki.riihimaenseurakunta.fi/auth/callback`

This URL **must be registered** in your Tunnus OIDC client settings.

## How It Works (Technical)

1. User clicks **SSO** button
2. Browser redirected to `GET /oauth/authorize` with PKCE parameters
3. Backend relays to Tunnus OIDC `/auth` endpoint
4. User authenticates at Tunnus
5. Tunnus redirects back to `{BASE_URL}/auth/callback?code=...&state=...`
6. Frontend component exchanges code for token via `POST /oauth/token`
7. The API stores the tokens server-side and sets an httpOnly `session_token` cookie
8. User can now access the application
9. API calls send the session cookie automatically

## Logout

Click the logout button (exit icon) in top-right of navbar to:

- End the server-side session and clear the cookie
- Return to login page

## Features

- **PKCE Protection** - Prevents authorization code interception
- **State Validation** - CSRF attack prevention
- **Short-lived Tokens** - Default 1-hour expiration
- **Automatic Expiration** - The session ends when the Tunnus sign-in expires (1 hour by default); the app then shows sign-in
- **Server-side Tokens** - Tokens never reach the browser; only an httpOnly cookie does
- **Mobile Friendly** - Responsive login page
- **Responsive Design** - Works on all screen sizes

## Testing Locally

```bash
# Terminal 1: Web frontend
cd packages/web
npm install
npm run dev
# Opens http://localhost:4173

# Terminal 2: API backend
cd packages/api
npm install
npm run dev
# Runs on http://localhost:3000

# In browser:
# 1. Navigate to http://localhost:4173
# 2. Click SSO button
# 3. Authenticate at Tunnus
# 4. Should return to app
```

## Environment Variables

```bash
# OIDC Identity Provider
OIDC_ISSUER=https://tunnus.riihimaenseurakunta.fi
OIDC_CLIENT_ID=valopankki

# Public base URL for OAuth callback
BASE_URL=http://localhost:4173              # dev
BASE_URL=https://valopankki.example.fi     # prod
```

## Troubleshooting

| Issue                     | Solution                                                |
| ------------------------- | ------------------------------------------------------- |
| "Invalid redirect_uri"    | Verify `BASE_URL/auth/callback` is registered in Tunnus |
| "PKCE verifier not found" | Clear browser storage, disable private mode             |
| White screen at callback  | Check browser console for errors, verify `BASE_URL`     |
| Signed out unexpectedly   | Session expired: sign in again                          |

## For More Details

- **Setup Guide:** `docs/SSO_LOGIN_SETUP.md`
- **Config Reference:** `OIDC_CONFIG_REFERENCE.md`
- **Auth Module:** `packages/web/src/auth.ts`
- **API Integration:** `packages/web/src/api.ts`

## OAuth Endpoints (Backend)

The backend provides these OAuth endpoints:

| Endpoint                                  | Method | Purpose                                |
| ----------------------------------------- | ------ | -------------------------------------- |
| `/oauth/authorize`                        | GET    | Relay to Tunnus authorization endpoint |
| `/oauth/token`                            | POST   | Relay to Tunnus token endpoint         |
| `/.well-known/oauth-authorization-server` | GET    | OAuth server metadata                  |

These are implemented in `packages/api/src/mcp/http.ts` and automatically registered via `mountMcpHttp()`.

---

**Status:** ✅ Implementation Complete  
**Ready to test:** Yes, with proper Tunnus OIDC client registration  
**Production ready:** Yes (with HTTPS in BASE_URL)
