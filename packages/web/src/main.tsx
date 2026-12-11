import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { LoginPage } from './components/LoginPage.js';
import { OAuthCallback } from './components/OAuthCallback.js';
import { isAuthenticated } from './auth.js';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Root element not found');
}

// Determine which component to render based on current path and auth state
function getComponent() {
  const path = window.location.pathname;

  // OAuth callback handler
  if (path === '/auth/callback') {
    return <OAuthCallback />;
  }

  // Show login page if not authenticated
  if (!isAuthenticated()) {
    return <LoginPage />;
  }

  // Show main app if authenticated
  return <App />;
}

createRoot(root).render(
  <StrictMode>
    {getComponent()}
  </StrictMode>,
);

