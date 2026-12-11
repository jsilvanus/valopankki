# Valopankki OIDC SSO Configuration Summary

## Quick Reference for Tunnus OIDC Setup

Use these values when registering a new OAuth 2.0 client in your Tunnus instance for Valopankki SSO.

### OAuth Client Settings

| Setting           | Value        | Notes                          |
| ----------------- | ------------ | ------------------------------ |
| **Client Name**   | Valopankki   | Display name in Tunnus admin   |
| **Client ID**     | `valopankki` | Used in OIDC_CLIENT_ID env var |
| **Client Type**   | Public (SPA) | No client secret (uses PKCE)   |
| **Redirect URIs** | See below    | Must match BASE_URL env var    |

### Redirect URIs (OAuth Callback)

Register **all applicable** URIs based on your deployment:

**Local Development:**

```
http://localhost:4173/auth/callback
```

**Staging:**

```
https://valopankki-staging.riihimaenseurakunta.fi/auth/callback
```

**Production:**

```
https://valopankki.riihimaenseurakunta.fi/auth/callback
```

### OAuth Flow Configuration

| Setting                 | Value                                 |
| ----------------------- | ------------------------------------- |
| **Response Types**      | `code` (Authorization Code)           |
| **Grant Types**         | `authorization_code`, `refresh_token` |
| **PKCE**                | Required (S256 method)                |
| **Token Endpoint Auth** | `none` (public client)                |

### OIDC Scopes

Enable these scopes in Tunnus:

- `openid` (required for OIDC)
- `profile` (name, picture)
- `email` (email address)

### Token Settings

| Setting                    | Recommended Value         |
| -------------------------- | ------------------------- |
| **Access Token Lifetime**  | 3600 seconds (1 hour)     |
| **Refresh Token Lifetime** | 2592000 seconds (30 days) |
| **Token Format**           | JWT                       |

### Valopankki Environment Variables

```bash
# OIDC Identity Provider
OIDC_ISSUER=https://tunnus.riihimaenseurakunta.fi
OIDC_CLIENT_ID=valopankki

# Public base URL for OAuth callback
# MUST match one of your registered redirect URIs above
BASE_URL=http://localhost:4173              # dev
BASE_URL=https://valopankki.../auth/callback # prod
```

### Key API Endpoints

| Endpoint                                  | Method | Purpose                                            |
| ----------------------------------------- | ------ | -------------------------------------------------- |
| `/oauth/authorize`                        | GET    | OAuth authorization relay to Tunnus                |
| `/oauth/token`                            | POST   | Token exchange (authorization code → access token) |
| `/auth/callback`                          | GET    | OAuth callback handler (web frontend route)        |
| `/.well-known/oauth-authorization-server` | GET    | OAuth server metadata                              |

### Authorization Code Flow (PKCE)

```
1. POST /oauth/authorize
   → Relay to: https://tunnus.../auth
   → Parameters: client_id, redirect_uri, code_challenge, state, scope, ...

2. User authenticates at Tunnus

3. Redirect back to: {BASE_URL}/auth/callback
   → With: code, state

4. POST /oauth/token (from browser)
   → Relay to: https://tunnus.../token
   → Exchange code for access_token using code_verifier (PKCE)

5. Store access_token in localStorage

6. Redirect to main app
```

### Browser Storage

| Key                           | Value            | Lifetime               |
| ----------------------------- | ---------------- | ---------------------- |
| `valopankki_access_token`     | JWT access token | Until expiration       |
| `valopankki_token_expires_at` | Timestamp (ms)   | Until expiration       |
| `oauth_code_verifier`         | PKCE verifier    | Deleted after callback |
| `oauth_state`                 | CSRF state token | Deleted after callback |

### Web Frontend Components

- **Login Page:** `http://localhost:4173/` (unauthenticated users)
- **SSO Button:** Text "SSO", redirects to `/oauth/authorize`
- **Callback Handler:** Auto-processes OAuth response at `/auth/callback`
- **Logout Button:** Clears token, redirects to login

### Security Features

✓ PKCE (Proof Key for Code Exchange) - prevents authorization code interception  
✓ State parameter - prevents CSRF attacks  
✓ Short-lived access tokens (1 hour default)  
✓ CORS configured for cross-origin requests  
✓ Secure token storage in localStorage

### Testing the Integration

1. Set `BASE_URL` to match your Tunnus redirect URI
2. Start web frontend: `npm run dev` (port 4173)
3. Start API server: `npm run dev` (port 3000)
4. Open `http://localhost:4173` in browser
5. Click **SSO** button on login page
6. Authenticate at Tunnus
7. Should redirect back to callback handler
8. Should show main app if successful

### Troubleshooting Checklist

- [ ] Redirect URI registered in Tunnus matches `BASE_URL/auth/callback`
- [ ] `OIDC_ISSUER` points to correct Tunnus instance
- [ ] `OIDC_CLIENT_ID` matches registered client ID in Tunnus
- [ ] PKCE enabled in Tunnus OAuth client settings
- [ ] Scopes `openid`, `profile`, `email` are allowed
- [ ] Grant type `authorization_code` is enabled
- [ ] Response type `code` is selected
- [ ] API server can reach Tunnus token endpoint (network/firewall)
- [ ] Browser allows localStorage (privacy settings)
- [ ] API server and web frontend are configured with correct URLs

---

**For complete setup instructions, see:** `docs/SSO_LOGIN_SETUP.md`
