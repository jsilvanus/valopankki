import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { LoginPage } from './components/LoginPage.js';
import { OAuthCallback } from './components/OAuthCallback.js';
import { withBasePath } from './basePath.js';
import { SIGNED_OUT_EVENT } from './api.js';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Root element not found');
}

// Component that checks authentication by calling /api/auth/userinfo
function AppWrapper() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check session by calling /api/auth/userinfo endpoint
    async function checkAuth() {
      try {
        const response = await fetch(withBasePath('/api/auth/userinfo'), {
          method: 'GET',
          credentials: 'include',
        });
        setIsAuthenticated(response.ok);
      } catch {
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
      }
    }

    checkAuth();
  }, []);

  // An API call answered 401: the session has ended, so show sign-in.
  useEffect(() => {
    const onSignedOut = () => setIsAuthenticated(false);
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut);
  }, []);

  if (isLoading) {
    return <div>Ladataan...</div>;
  }

  const path = window.location.pathname;
  const callbackPath = withBasePath('/auth/callback');

  // OAuth callback handler
  if (path === callbackPath || path === '/auth/callback') {
    return <OAuthCallback />;
  }

  // Show login page if not authenticated
  if (!isAuthenticated) {
    return <LoginPage />;
  }

  // Show main app if authenticated
  return <App />;
}

createRoot(root).render(
  <StrictMode>
    <AppWrapper />
  </StrictMode>,
);
