import crypto from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  verifyTunnusToken,
  parseValopankkiGroup,
  isAgentAccount,
  type AuthContext,
  type VerifiedTunnusToken,
} from '../auth.js';
import { prisma } from '../db.js';
import type { OIDCService } from '../services/oidcService.js';

/**
 * Claims check for web sign-in. Only `sub` is required: an address is optional.
 * Returns the refusal, or null when the sign-in may continue.
 */
export function webSignInRefusal(
  claims: Pick<VerifiedTunnusToken, 'sub' | 'accountType'>,
): { status: number; error: string; error_description: string } | null {
  if (isAgentAccount(claims.accountType)) {
    return {
      status: 403,
      error: 'access_denied',
      error_description: 'This account type cannot sign in to Valopankki',
    };
  }
  return null;
}

export interface AuthRouteOptions {
  oidcService: OIDCService;
  publicUrl: string;
  domainPath?: string;
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  options: AuthRouteOptions,
): Promise<void> {
  const { oidcService, publicUrl, domainPath = '' } = options;

  const normalizedPublicUrl = publicUrl.replace(/\/+$/, '');
  const defaultRedirect = domainPath && domainPath !== '/' ? domainPath : '/';

  const handleAuthorize = async (
    redirectUri: string | undefined,
    reply: import('fastify').FastifyReply,
  ) => {
    const { codeVerifier, codeChallenge } = oidcService.generatePKCEChallenge();
    const state = oidcService.generateState();

    // Store state and code_verifier in httpOnly cookies (server-side session storage)
    // These are temporary and will be cleared after callback
    reply.setCookie('oauth_state', state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 10 * 60, // 10 minutes in seconds
    });

    reply.setCookie('oauth_code_verifier', codeVerifier, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 10 * 60, // 10 minutes in seconds
    });

    const authUrl = oidcService.buildAuthorizationUrl({
      state,
      codeChallenge,
      ...(redirectUri && { redirectUri }),
    });

    return reply.redirect(authUrl);
  };

  /**
   * GET /api/auth/authorize
   * Start OAuth 2.0 flow via browser navigation
   */
  app.get<{ Querystring: { redirect_uri?: string } }>(
    '/api/auth/authorize',
    async (request, reply) => {
      return handleAuthorize(request.query?.redirect_uri, reply);
    },
  );

  /**
   * POST /api/auth/authorize
   * Start OAuth 2.0 flow by redirecting to Tunnus authorization endpoint
   */
  app.post<{ Body: { redirectUri?: string } }>('/api/auth/authorize', async (request, reply) => {
    return handleAuthorize(request.body?.redirectUri, reply);
  });

  /**
   * GET /api/auth/callback
   * OAuth callback handler - exchanges authorization code for token
   */
  app.get<{ Querystring: { code?: string; state?: string; error?: string } }>(
    '/api/auth/callback',
    async (request, reply) => {
      const { code, state, error } = request.query;

      // Handle OIDC errors from Tunnus
      if (error) {
        return reply.code(400).send({
          error,
          error_description: 'Authorization failed at identity provider',
        });
      }

      if (!code || !state) {
        return reply.code(400).send({
          error: 'invalid_request',
          error_description: 'Missing code or state parameter',
        });
      }

      // Verify state parameter (CSRF protection)
      const storedState = request.cookies.oauth_state;
      const codeVerifier = request.cookies.oauth_code_verifier;

      if (state !== storedState) {
        return reply.code(403).send({
          error: 'invalid_state',
          error_description: 'State parameter mismatch',
        });
      }

      if (!codeVerifier) {
        return reply.code(400).send({
          error: 'invalid_request',
          error_description: 'Missing code verifier',
        });
      }

      try {
        // Exchange authorization code for token
        const tokens = await oidcService.exchangeCode({
          code,
          codeVerifier,
        });

        // Verify and decode the ID token
        const payload = await verifyTunnusToken(tokens.idToken);

        if (!payload.sub) {
          throw new Error('Invalid token: missing sub claim');
        }
        const refusal = webSignInRefusal(payload);
        if (refusal) {
          return reply.code(refusal.status).send({
            error: refusal.error,
            error_description: refusal.error_description,
          });
        }

        // Parse groups to ValopankkiRights
        const groups = payload.groups || [];
        // Create or update session
        const sessionToken = crypto.randomBytes(32).toString('hex');
        const expiresAt = tokens.expiresIn
          ? new Date(Date.now() + tokens.expiresIn * 1000)
          : new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours default

        // Store session in database
        await prisma.oIDCSession.upsert({
          where: { userSub: payload.sub },
          update: {
            userEmail: payload.email,
            userName: payload.name,
            userGroups: groups,
            accessToken: tokens.accessToken || tokens.idToken,
            refreshToken: tokens.refreshToken || null,
            tokenExpiresAt: expiresAt,
            sessionToken,
            lastActivityAt: new Date(),
            userAgent: request.headers['user-agent'] || null,
            ipAddress: request.ip || null,
          },
          create: {
            userSub: payload.sub,
            userEmail: payload.email,
            userName: payload.name,
            userGroups: groups,
            accessToken: tokens.accessToken || tokens.idToken,
            refreshToken: tokens.refreshToken || null,
            tokenExpiresAt: expiresAt,
            sessionToken,
            userAgent: request.headers['user-agent'] || null,
            ipAddress: request.ip || null,
          },
        });

        // Set secure session cookie
        reply.setCookie('session_token', sessionToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 24 * 60 * 60, // 24 hours in seconds
          path: '/',
        });

        // Clear temporary OAuth cookies
        reply.clearCookie('oauth_state', { path: '/' });
        reply.clearCookie('oauth_code_verifier', { path: '/' });

        // Redirect to home page
        const redirectTo = request.cookies.oauth_redirect_to || defaultRedirect;
        reply.clearCookie('oauth_redirect_to', { path: '/' });
        return reply.redirect(redirectTo);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        return reply.code(400).send({
          error: 'server_error',
          error_description: message,
        });
      }
    },
  );

  /**
   * GET /api/auth/userinfo
   * Return current authenticated user info
   */
  app.get('/api/auth/userinfo', async (request, reply) => {
    const sessionToken = request.cookies.session_token;

    if (!sessionToken) {
      return reply.code(401).send({
        error: 'unauthorized',
        error_description: 'Missing session token',
      });
    }

    try {
      const session = await prisma.oIDCSession.findUnique({
        where: { sessionToken },
      });

      if (!session) {
        return reply.code(401).send({
          error: 'unauthorized',
          error_description: 'Session not found',
        });
      }

      // Check if token is expired
      if (session.tokenExpiresAt && new Date() > session.tokenExpiresAt) {
        return reply.code(401).send({
          error: 'token_expired',
          error_description: 'Session has expired',
        });
      }

      // Update last activity
      await prisma.oIDCSession.update({
        where: { id: session.id },
        data: { lastActivityAt: new Date() },
      });

      return {
        sub: session.userSub,
        email: session.userEmail,
        name: session.userName,
        groups: session.userGroups || [],
      };
    } catch (error) {
      return reply.code(500).send({
        error: 'server_error',
        error_description: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * POST /api/auth/logout
   * Clear session and log out user
   */
  app.post('/api/auth/logout', async (request, reply) => {
    const sessionToken = request.cookies.session_token;

    if (sessionToken) {
      try {
        await prisma.oIDCSession.deleteMany({
          where: { sessionToken },
        });
      } catch {
        // Ignore database errors during logout
      }
    }

    reply.clearCookie('session_token', { path: '/' });
    reply.send({ success: true });
  });

  /**
   * GET /.well-known/openid-configuration
   * RFC 8414 OpenID Connect Discovery endpoint
   */
  app.get('/.well-known/openid-configuration', async () => {
    return {
      issuer: normalizedPublicUrl,
      authorization_endpoint: `${normalizedPublicUrl}/api/auth/authorize`,
      token_endpoint: `${normalizedPublicUrl}/api/auth/token`,
      userinfo_endpoint: `${normalizedPublicUrl}/api/auth/userinfo`,
      scopes_supported: ['openid', 'email', 'profile'],
      grant_types_supported: ['authorization_code'],
      response_types_supported: ['code'],
      response_modes_supported: ['query', 'form_post'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'],
      claims_supported: ['sub', 'email', 'name', 'groups', 'iat', 'exp'],
      token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
      code_challenge_methods_supported: ['S256'],
    };
  });

  /**
   * Middleware to enforce authentication on protected routes
   * Usage: app.get('/protected', { preHandler: requireAuth }, handler)
   */
  app.decorate('requireAuth', async (request: FastifyRequest & { auth?: AuthContext }) => {
    const sessionToken = request.cookies.session_token;

    if (!sessionToken) {
      throw {
        statusCode: 401,
        message: 'Unauthorized: Missing session token',
      };
    }

    try {
      const session = await prisma.oIDCSession.findUnique({
        where: { sessionToken },
      });

      if (!session) {
        throw {
          statusCode: 401,
          message: 'Unauthorized: Session not found',
        };
      }

      if (session.tokenExpiresAt && new Date() > session.tokenExpiresAt) {
        throw {
          statusCode: 401,
          message: 'Unauthorized: Session expired',
        };
      }

      // Attach auth context to request
      const groups = session.userGroups || [];
      const parsedRights = groups
        .map((g: string) => parseValopankkiGroup(g))
        .filter((r): r is ReturnType<typeof parseValopankkiGroup> => r !== null);

      request.auth = {
        userId: session.id,
        sub: session.userSub,
        email: session.userEmail,
        name: session.userName,
        parishSlug: 'riihimaki', // Default parish
        orgId: session.id,
        isSuperuser: false,
        rights: parsedRights,
        canAccess: () => true, // TODO: Implement proper access control
      } as AuthContext;

      // Update last activity
      await prisma.oIDCSession.update({
        where: { id: session.id },
        data: { lastActivityAt: new Date() },
      });
    } catch (error) {
      throw {
        statusCode: 401,
        message: error instanceof Error ? error.message : 'Unauthorized',
      };
    }
  });
}
