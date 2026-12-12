import React, { useEffect, useState } from 'react';
import { handleOAuthCallback } from '../auth.js';
import { withBasePath } from '../basePath.js';

export const OAuthCallback: React.FC = () => {
  const [status, setStatus] = useState<'processing' | 'success' | 'error'>('processing');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const processCallback = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        const state = params.get('state');

        if (!code || !state) {
          setStatus('error');
          setError('Missing authorization code or state');
          return;
        }

        const success = await handleOAuthCallback(code, state);

        if (success) {
          setStatus('success');
          // Redirect to home page after successful login
          setTimeout(() => {
            window.location.href = withBasePath('/');
          }, 500);
        } else {
          setStatus('error');
          setError('Failed to exchange authorization code for token');
        }
      } catch (err) {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Unknown error occurred');
      }
    };

    processCallback();
  }, []);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        fontFamily: 'sans-serif',
      }}
    >
      {status === 'processing' && (
        <div style={{ textAlign: 'center' }}>
          <h2>Processing login...</h2>
          <div
            style={{
              marginTop: '20px',
              width: '40px',
              height: '40px',
              border: '4px solid #f3f3f3',
              borderTop: '4px solid #667eea',
              borderRadius: '50%',
              animation: 'spin 1s linear infinite',
              margin: '0 auto',
            }}
          />
          <style>{`
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          `}</style>
        </div>
      )}

      {status === 'success' && (
        <div style={{ textAlign: 'center', color: 'green' }}>
          <h2>✓ Login successful</h2>
          <p>Redirecting...</p>
        </div>
      )}

      {status === 'error' && (
        <div style={{ textAlign: 'center', color: 'red' }}>
          <h2>✗ Login failed</h2>
          <p>{error}</p>
          <a href="/" style={{ marginTop: '20px', display: 'inline-block', color: '#667eea' }}>
            Return to login
          </a>
        </div>
      )}
    </div>
  );
};
