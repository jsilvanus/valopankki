# Valopankki SSO Login Implementation - Summary

## ✅ Implementation Complete

An SSO login button has been successfully implemented with full OIDC integration.

---

## 🔐 Callback & Redirect URLs

### OAuth Callback URL Structure

```
{BASE_URL}/auth/callback
```

### Examples by Environment

**Local Development:**

```
http://localhost:4173/auth/callback
```

**Production Example:**

```
https://valopankki.riihimaenseurakunta.fi/auth/callback
```

**Staging Example:**

```
https://valopankki-staging.riihimaenseurakunta.fi/auth/callback
```

---

## 🔧 Environment Variables Required

Add these to your `.env` file:

```bash
# OIDC Identity Provider Configuration
OIDC_ISSUER=https://tunnus.riihimaenseurakunta.fi
OIDC_CLIENT_ID=valopankki

# Public base URL (used to construct OAuth callback URL)
# This MUST match one of the redirect URIs registered in Tunnus
BASE_URL=http://localhost:4173              # for local development
# BASE_URL=https://valopankki.riihimaenseurakunta.fi  # for production
```

---

## 📋 Tunnus OIDC Client Registration Checklist

When registering a new OAuth 2.0 client in Tunnus for Valopankki:

### Basic Settings

- [ ] **Client Name:** `Valopankki`
- [ ] **Client ID:** `valopankki` (or match your OIDC_CLIENT_ID)
- [ ] **Client Type:** Public (SPA) - no client secret needed

### OAuth Configuration

- [ ] **Response Types:** `code` (Authorization Code Flow)
- [ ] **Grant Types:**
  - [ ] `authorization_code` (required)
  - [ ] `refresh_token` (optional)
- [ ] **PKCE:** Required (S256 method)
- [ ] **Token Endpoint Auth:** `none` (public client)

### Redirect URIs (Register ALL that apply)

Register these exact URLs:

- [ ] `http://localhost:4173/auth/callback` (local dev)
- [ ] `https://valopankki-staging.riihimaenseurakunta.fi/auth/callback` (staging)
- [ ] `https://valopankki.riihimaenseurakunta.fi/auth/callback` (production)

### OIDC Scopes

Enable these scopes:

- [ ] `openid` (required for OIDC)
- [ ] `profile` (name, picture, etc.)
- [ ] `email` (email address)

### Token Settings

- [ ] **Access Token Lifetime:** `3600` seconds (1 hour)
- [ ] **Refresh Token Lifetime:** `2592000` seconds (30 days)
- [ ] **Token Format:** JWT

---

## 🎯 Key Configuration Values for Tunnus

| Parameter                  | Value                                 | Notes                            |
| -------------------------- | ------------------------------------- | -------------------------------- |
| **Client ID**              | `valopankki`                          | Used in OIDC_CLIENT_ID           |
| **Authorization Endpoint** | `{OIDC_ISSUER}/auth`                  | Auto-discovered from OIDC_ISSUER |
| **Token Endpoint**         | `{OIDC_ISSUER}/token`                 | Auto-discovered from OIDC_ISSUER |
| **JWKS URI**               | `{OIDC_ISSUER}/.well-known/jwks.json` | For token verification           |
| **Redirect URI**           | `{BASE_URL}/auth/callback`            | Computed from BASE_URL env var   |
| **Scope**                  | `openid profile email`                | Fixed scope string               |
| **Response Type**          | `code`                                | Authorization code flow          |
| **Grant Type**             | `authorization_code`                  | Required for token exchange      |
| **PKCE**                   | `S256`                                | Required for security            |

---

## 📱 Frontend Components

### Login Page

- **Path:** `packages/web/src/components/LoginPage.tsx`
- **Button Text:** "SSO"
- **Style:** Gradient purple background, responsive
- **Action:** Initiates PKCE authorization code flow

### OAuth Callback Handler

- **Path:** `packages/web/src/components/OAuthCallback.tsx`
- **Route:** `/auth/callback`
- **Function:** Processes authorization response, exchanges code for token
- **Result:** Stores token and redirects to main app

### Logout Button

- **Location:** Top-right of navbar
- **Icon:** Exit/LogOut icon
- **Action:** Clears token and returns to login

---

## 🔄 OAuth 2.0 PKCE Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        Valopankki (SPA)                         │
│                   packages/web/src/                             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ 1. User clicks SSO
                              ↓
                    ┌─────────────────┐
                    │  LoginPage.tsx  │
                    │   "SSO" button  │
                    └────────┬────────┘
                             │
                             │ 2. initiateOidcLogin()
                             │    - Generate PKCE code verifier
                             │    - Create code challenge (SHA-256)
                             │    - Generate state token
                             ↓
        ┌──────────────────────────────────┐
        │  GET /oauth/authorize            │
        │  ?client_id=valopankki           │
        │  &response_type=code             │
        │  &redirect_uri=...callback       │
        │  &scope=openid profile email     │
        │  &code_challenge=...             │
        │  &code_challenge_method=S256     │
        │  &state=...                      │
        └────────┬─────────────────────────┘
                 │
     [Valopankki API Relay]
                 │
                 │ 3. Relay to Tunnus
                 ↓
        ┌──────────────────────────────────┐
        │  Tunnus OIDC Provider            │
        │  GET /auth                       │
        │  (relayed params)                │
        └────────┬─────────────────────────┘
                 │
                 │ 4. User logs in
                 │    at Tunnus
                 │
                 │ 5. Redirect back
                 ↓
        ┌──────────────────────────────────┐
        │  {BASE_URL}/auth/callback        │
        │  ?code=AUTHORIZATION_CODE        │
        │  &state=...                      │
        └────────┬─────────────────────────┘
                 │
     [Browser loads OAuthCallback.tsx]
                 │
                 │ 6. handleOAuthCallback()
                 │    - Verify state
                 │    - Retrieve code_verifier
                 ↓
        ┌──────────────────────────────────┐
        │  POST /oauth/token               │
        │  grant_type=authorization_code  │
        │  &code=...                       │
        │  &code_verifier=...              │
        │  &redirect_uri=...callback       │
        └────────┬─────────────────────────┘
                 │
     [Valopankki API Relay]
                 │
                 │ 7. Relay to Tunnus
                 ↓
        ┌──────────────────────────────────┐
        │  Tunnus OIDC Provider            │
        │  POST /token                     │
        │  (relayed params)                │
        └────────┬─────────────────────────┘
                 │
                 │ 8. Return
                 ↓
                Response:
                {
                  "access_token": "eyJhbGc...",
                  "token_type": "Bearer",
                  "expires_in": 3600
                }
                 │
                 │ 9. Store in localStorage
                 │    valopankki_access_token
                 │
                 │ 10. Redirect to /
                 ↓
        ┌──────────────────────────────────┐
        │  Valopankki Main App (App.tsx)   │
        │  - User authenticated            │
        │  - Bearer token ready            │
        │  - Can access resources          │
        └──────────────────────────────────┘
```

---

## 🔐 API Endpoints (Backend)

The backend provides these OAuth/OIDC endpoints:

| Endpoint                                  | Method | Description                             |
| ----------------------------------------- | ------ | --------------------------------------- |
| `/oauth/authorize`                        | GET    | Relay to Tunnus authorization endpoint  |
| `/oauth/token`                            | POST   | Relay to Tunnus token exchange endpoint |
| `/.well-known/oauth-authorization-server` | GET    | OAuth server metadata                   |
| `/.well-known/oauth-protected-resource`   | GET    | Protected resource metadata             |

**Location:** `packages/api/src/mcp/http.ts` (lines 220-280)

---

## 🛠️ Implementation Details

### Web Frontend (packages/web/src/)

**New Files:**

- `auth.ts` - OIDC utilities (5.8 KB)
  - `initiateOidcLogin()` - Start OIDC flow
  - `handleOAuthCallback()` - Process callback
  - `getAccessToken()` - Retrieve token
  - `isAuthenticated()` - Check auth status
  - `logout()` - Clear session

- `components/LoginPage.tsx` - Login UI
  - SSO button
  - Gradient background
  - Responsive design

- `components/LoginPage.css` - Login styling
- `components/OAuthCallback.tsx` - Callback handler

**Modified Files:**

- `main.tsx` - Added routing for login/callback
- `api.ts` - Integrated real OIDC token support
- `components/Header.tsx` - Added logout button
- `styles.css` - Added logout button styling

### Documentation

- `docs/SSO_LOGIN_SETUP.md` - Complete setup guide
- `OIDC_CONFIG_REFERENCE.md` - Quick reference
- `SSO_LOGIN_QUICKSTART.md` - Quick start guide

---

## 🧪 Testing

### Local Testing

1. **Set environment:**

   ```bash
   BASE_URL=http://localhost:4173
   OIDC_ISSUER=https://tunnus.riihimaenseurakunta.fi
   OIDC_CLIENT_ID=valopankki
   ```

2. **Start services:**

   ```bash
   # Terminal 1
   cd packages/web && npm run dev

   # Terminal 2
   cd packages/api && npm run dev
   ```

3. **Test flow:**
   - Open http://localhost:4173
   - Click SSO button
   - Authenticate at Tunnus
   - Should redirect back and show main app

### Production Testing

1. Set `BASE_URL=https://your-domain.com`
2. Register redirect URI in Tunnus: `https://your-domain.com/auth/callback`
3. Deploy and test

---

## 📝 Next Steps

1. ✅ **Copy OAuth client settings** from this document
2. ✅ **Register OAuth client in Tunnus** admin panel
3. ✅ **Set environment variables** in `.env`:
   ```bash
   BASE_URL=http://localhost:4173              # dev
   OIDC_ISSUER=https://tunnus.riihimaenseurakunta.fi
   OIDC_CLIENT_ID=valopankki
   ```
4. ✅ **Test locally** by running `npm run dev` on both packages
5. ✅ **Deploy to production** when ready

---

## ⚙️ Configuration Summary

| Component       | Setting         | Value                                                 |
| --------------- | --------------- | ----------------------------------------------------- |
| **Frontend**    | Login Page      | `LoginPage.tsx` with SSO button                       |
| **Frontend**    | Callback Route  | `/auth/callback` → `OAuthCallback.tsx`                |
| **Frontend**    | Auth Storage    | localStorage (token + expiration)                     |
| **API**         | Authorize Relay | `GET /oauth/authorize` → Tunnus `/auth`               |
| **API**         | Token Relay     | `POST /oauth/token` → Tunnus `/token`                 |
| **Environment** | OIDC_ISSUER     | `https://tunnus.riihimaenseurakunta.fi`               |
| **Environment** | OIDC_CLIENT_ID  | `valopankki`                                          |
| **Environment** | BASE_URL        | `http://localhost:4173` (dev) or `https://...` (prod) |
| **Tunnus**      | Redirect URI    | `{BASE_URL}/auth/callback`                            |
| **Tunnus**      | Scopes          | `openid profile email`                                |
| **Tunnus**      | Grant Type      | `authorization_code`                                  |
| **Tunnus**      | PKCE            | Required (S256)                                       |

---

**Status:** ✅ Implementation Complete and Ready to Use
