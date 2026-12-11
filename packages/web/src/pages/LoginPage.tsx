import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import '../styles/login.css';

export function LoginPage() {
  const { login, isLoading, error, clearError } = useAuth();
  const [showSignUp, setShowSignUp] = useState(false);
  const [email, setEmail] = useState('');

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    await login(email);
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    clearError();
    // For now, sign up uses the same flow as login
    // Users will sign up directly in Tunnus
    await login(email);
  };

  const handleTabSwitch = (isSignUp: boolean) => {
    setShowSignUp(isSignUp);
    setEmail('');
    clearError();
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <h1 className="login-title">Valopankki</h1>
            <p className="login-subtitle">Seurakunnan mediakirjasto</p>
          </div>

          {error && (
            <div className="login-error" role="alert">
              <span>{error}</span>
              <button className="error-dismiss" onClick={clearError} aria-label="Dismiss error">
                ×
              </button>
            </div>
          )}

          <div className="login-tabs">
            <button
              className={`tab ${!showSignUp ? 'active' : ''}`}
              onClick={() => handleTabSwitch(false)}
              disabled={isLoading}
            >
              Kirjaudu sisään
            </button>
            <button
              className={`tab ${showSignUp ? 'active' : ''}`}
              onClick={() => handleTabSwitch(true)}
              disabled={isLoading}
            >
              Rekisteröidy
            </button>
          </div>

          {!showSignUp ? (
            <form className="login-form" onSubmit={handleSignIn}>
              <div className="form-group">
                <label htmlFor="email-signin" className="form-label">
                  Sähköpostiosoite
                </label>
                <input
                  id="email-signin"
                  type="email"
                  placeholder="user@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  className="form-input"
                  aria-label="Email for sign in"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="login-button"
                aria-busy={isLoading}
              >
                {isLoading ? 'Ladataan...' : 'Kirjaudu sisään'}
              </button>

              <p className="login-help">
                Saat sähköpostiisi kertakäyttöisen koodin, jolla voit kirjautua sisään.
              </p>
            </form>
          ) : (
            <form className="login-form" onSubmit={handleSignUp}>
              <div className="form-group">
                <label htmlFor="email-signup" className="form-label">
                  Sähköpostiosoite
                </label>
                <input
                  id="email-signup"
                  type="email"
                  placeholder="user@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  className="form-input"
                  aria-label="Email for registration"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading || !email}
                className="login-button"
                aria-busy={isLoading}
              >
                {isLoading ? 'Ladataan...' : 'Luo tunnus'}
              </button>

              <p className="login-help">
                Sinulla on oltava kelvollinen sähköpostiosoite tunnus-palvelun käyttämiseksi.
              </p>
            </form>
          )}

          <div className="login-footer">
            <p className="login-info">
              🔒 Turvallinen OpenID Connect -todentaminen Tunnus-palvelun kautta
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
