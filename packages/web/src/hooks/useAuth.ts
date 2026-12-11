import { useState, useEffect, useCallback, useRef } from 'react';

export interface OIDCUser {
  sub: string;
  email: string;
  name?: string;
  groups: string[];
}

export interface UseAuthReturn {
  user: OIDCUser | null;
  isLoading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  login: (email?: string) => Promise<void>;
  logout: () => Promise<void>;
  register: (email: string) => Promise<void>;
  clearError: () => void;
}

/**
 * React hook for OIDC authentication with Tunnus
 */
export function useAuth(): UseAuthReturn {
  const [user, setUser] = useState<OIDCUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const checkAuthRef = useRef(false);

  // Check authentication status on mount
  useEffect(() => {
    if (checkAuthRef.current) return; // Prevent double-check in React StrictMode
    checkAuthRef.current = true;

    const checkAuth = async () => {
      try {
        const response = await fetch('/api/auth/userinfo', {
          credentials: 'include', // Include cookies
        });

        if (response.ok) {
          const userData = await response.json() as OIDCUser;
          setUser(userData);
          setError(null);
        } else if (response.status === 401) {
          // Not authenticated, which is fine
          setUser(null);
        } else {
          throw new Error(`Failed to fetch user info: ${response.statusText}`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        setError(message);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = useCallback(async (email?: string) => {
    setIsLoading(true);
    setError(null);

    try {
      // Store redirect path in cookie (will be cleared after callback)
      if (typeof window !== 'undefined') {
        document.cookie = `oauth_redirect_to=${encodeURIComponent(window.location.pathname)}; path=/`;
      }

      // Redirect to backend authorization endpoint
      const response = await fetch('/api/auth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ redirectUri: undefined }),
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(`Authorization failed: ${response.statusText}`);
      }

      // The backend will redirect, so we shouldn't reach here
      // This is handled by the redirect response
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message);
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(`Logout failed: ${response.statusText}`);
      }

      setUser(null);

      // Redirect to login page or home
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Logout failed';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(async (email: string) => {
    setIsLoading(true);
    setError(null);

    try {
      // For now, registration redirects to Tunnus sign-up
      // In the future, this could call a /api/auth/register endpoint
      // that creates a user account in Tunnus programmatically

      // Store email and redirect to login with sign-up flow
      if (typeof window !== 'undefined') {
        document.cookie = `signup_email=${encodeURIComponent(email)}; path=/`;
      }

      await login(email);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      setError(message);
      setIsLoading(false);
    }
  }, [login]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    user,
    isLoading,
    error,
    isAuthenticated: !!user,
    login,
    logout,
    register,
    clearError,
  };
}
