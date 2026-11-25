import React from 'react';
import { UploadCloud, BookOpen, Sparkles, ShieldCheck } from 'lucide-react';

interface HeaderProps {
  onOpenUpload: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenUpload }) => {
  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-section">
          <div className="brand-logo-badge" title="Riihimäen seurakunta">
            <Sparkles size={24} />
          </div>
          <div className="brand-title-group">
            <h1>Valopankki</h1>
            <div className="parish-subtitle">
              <span>Riihimäen seurakunta</span>
              <span>•</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                <ShieldCheck size={14} style={{ color: 'var(--color-gold)' }} /> Virallinen
                mediakirjasto &amp; Canva API
              </span>
            </div>
          </div>
        </div>

        <div className="header-actions">
          <a
            href="/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
            title="Avaa tekninen API- ja Canva-integraatiodokumentaatio"
          >
            <BookOpen size={16} />
            <span>API &amp; Canva -dokumentaatio</span>
          </a>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onOpenUpload}
            title="Lataa uusi kuva tai vektorigrafiikka Valopankkiin"
          >
            <UploadCloud size={18} />
            <span>+ Lataa uusi media</span>
          </button>
        </div>
      </div>
    </header>
  );
};
