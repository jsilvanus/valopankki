import crypto from 'node:crypto';

export interface OIDCConfig {
  issuer: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  scope: string[];
  jwksUri: string;
}

export interface PKCEChallenge {
  codeVerifier: string;
  codeChallenge: string;
}

export interface TokenResponse {
  idToken: string;
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
}

/**
 * OIDC Service: Handles OAuth 2.0 PKCE flow with Tunnus OIDC provider
 */
export class OIDCService {
  constructor(private config: OIDCConfig) {
    if (!config.issuer || !config.clientId) {
      throw new Error('Invalid OIDC configuration: missing issuer or clientId');
    }
  }

  /**
   * Generate PKCE code challenge and verifier
   * https://tools.ietf.org/html/rfc7636
   */
  generatePKCEChallenge(): PKCEChallenge {
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    return { codeVerifier, codeChallenge };
  }

  /**
   * Build authorization URL for Tunnus OIDC
   */
  buildAuthorizationUrl(params: {
    state: string;
    codeChallenge: string;
    redirectUri?: string;
  }): string {
    const url = new URL(`${this.config.issuer}/auth`);
    url.searchParams.set('client_id', this.config.clientId);
    url.searchParams.set('redirect_uri', params.redirectUri || this.config.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', this.config.scope.join(' '));
    url.searchParams.set('state', params.state);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    return url.toString();
  }

  /**
   * Exchange authorization code for token
   * https://tools.ietf.org/html/rfc6749#section-4.1.3
   */
  async exchangeCode(params: {
    code: string;
    codeVerifier: string;
    redirectUri?: string;
  }): Promise<TokenResponse> {
    const tokenUrl = `${this.config.issuer}/token`;

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      client_id: this.config.clientId,
      redirect_uri: params.redirectUri || this.config.redirectUri,
      code_verifier: params.codeVerifier,
    });
    if (this.config.clientSecret) {
      body.set('client_secret', this.config.clientSecret);
    }

    try {
      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Token exchange failed: ${response.status} ${error}`);
      }

      const data = (await response.json()) as {
        id_token?: string;
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };

      return {
        idToken: data.id_token || '',
        accessToken: data.access_token || undefined,
        refreshToken: data.refresh_token || undefined,
        expiresIn: data.expires_in,
      } as TokenResponse;
    } catch (error) {
      throw new Error(
        `OIDC token exchange error: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * Generate state parameter for CSRF protection
   */
  generateState(): string {
    return crypto.randomBytes(16).toString('hex');
  }
}

export function createOIDCService(): OIDCService {
  return new OIDCService({
    issuer: (process.env.OIDC_ISSUER || 'https://tunnus.riihimaenseurakunta.fi').replace(/\/$/, ''),
    clientId: process.env.OIDC_CLIENT_ID || 'valopankki',
    clientSecret: process.env.OIDC_CLIENT_SECRET || '',
    redirectUri:
      process.env.OIDC_REDIRECT_URI ||
      `${process.env.PUBLIC_URL || 'https://localhost:3000'}/api/auth/callback`,
    scope: ['openid', 'email', 'profile', 'groups'],
    jwksUri: `${(process.env.OIDC_ISSUER || 'https://tunnus.riihimaenseurakunta.fi').replace(/\/$/, '')}/jwks`,
  });
}
