import React from 'react';
import { Sparkles } from 'lucide-react';
import { initiateOidcLogin } from '../auth.js';
import './LoginPage.css';

export const LoginPage: React.FC = () => {
  const handleSSOClick = async () => {
    await initiateOidcLogin('valopankki');
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-box">
          {/* Logo / Brand */}
          <div className="login-brand">
            <Sparkles size={48} className="brand-icon" />
            <h1>Valopankki</h1>
            <p className="brand-subtitle">Parish Media Library & Brand Kit</p>
          </div>

          {/* Login Card */}
          <div className="login-card">
            <h2>Welcome</h2>
            <p className="login-description">
              Sign in with your parish account to access the media library
            </p>

            <button
              type="button"
              className="btn-sso"
              onClick={handleSSOClick}
              title="Sign in with Tunnus OIDC"
            >
              SSO
            </button>

            <div className="login-footer">
              <p className="text-muted">Powered by Tunnus Identity</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
