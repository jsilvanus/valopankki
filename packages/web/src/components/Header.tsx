import React from 'react';
import { UploadCloud, BookOpen, Sparkles, ShieldCheck, Building2 } from 'lucide-react';
import { getActiveParishSlug } from '../api.js';

interface HeaderProps {
  onOpenUpload: () => void;
  onOpenAdmin: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenUpload, onOpenAdmin }) => {
  const activeSlug = getActiveParishSlug();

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
              <span style={{ fontWeight: 600, color: 'var(--color-navy)' }}>
                {activeSlug.toUpperCase()}
              </span>
              <span>•</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                <ShieldCheck size={14} style={{ color: 'var(--color-gold)' }} /> Virallinen
                mediakirjasto &amp; Canva API
              </span>
            </div>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onOpenAdmin}
            title="Pääkäyttäjä: Hallitse seurakuntia ja ilmoituskoukkuja"
          >
            <Building2 size={16} />
            <span>Seurakunnat &amp; Webhookit</span>
          </button>

          <a
            href="/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
            title="Avaa tekninen API- ja Canva-integraatiodokumentaatio"
          >
            <BookOpen size={16} />
            <span>API &amp; Canva</span>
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
