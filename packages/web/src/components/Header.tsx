import React from 'react';
import { Camera, Sparkles, User as UserIcon, LogOut } from 'lucide-react';
import type { ActiveTab, UserProfile } from '../types.js';
import { logout } from '../auth.js';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenUpload: () => void;
  user: UserProfile;
  counts: {
    omat: number;
    kirjasto: number;
  };
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onOpenUpload,
  user,
  counts,
}) => {
  return (
    <header className="site-navbar">
      <div className="navbar-container">
        {/* Brand Left */}
        <div
          className="navbar-brand"
          onClick={() => onSelectTab('kirjasto')}
          role="button"
          tabIndex={0}
        >
          <div className="brand-logo-icon">
            <Sparkles size={20} />
          </div>
          <div className="brand-text">
            <span className="brand-title">Valopankki</span>
            <span className="brand-parish">{user.parishName || 'Riihimäki'}</span>
          </div>
        </div>

        {/* Center Primary Navigation Tabs: Omat | Kirjasto | Ilme | Hallinta */}
        <nav className="navbar-nav" aria-label="Päävalikko">
          <button
            type="button"
            className={`nav-link ${activeTab === 'omat' ? 'active' : ''}`}
            onClick={() => onSelectTab('omat')}
          >
            <span>Omat</span>
            {counts.omat > 0 && <span className="nav-badge">{counts.omat}</span>}
          </button>

          <button
            type="button"
            className={`nav-link ${activeTab === 'kirjasto' ? 'active' : ''}`}
            onClick={() => onSelectTab('kirjasto')}
          >
            <span>Kirjasto</span>
            {counts.kirjasto > 0 && <span className="nav-badge">{counts.kirjasto}</span>}
          </button>

          <button
            type="button"
            className={`nav-link ${activeTab === 'ilme' ? 'active' : ''}`}
            onClick={() => onSelectTab('ilme')}
          >
            <span>Ilme</span>
          </button>

          <button
            type="button"
            className={`nav-link ${activeTab === 'hallinta' ? 'active' : ''}`}
            onClick={() => onSelectTab('hallinta')}
          >
            <span>Hallinta</span>
          </button>
        </nav>

        {/* Right Action buttons */}
        <div className="navbar-actions">
          <button
            type="button"
            className="btn-capture-cta"
            onClick={onOpenUpload}
            title="Lataa tiedosto tai ota valokuva"
          >
            <Camera size={16} />
            <span className="cta-label">Lataa / Kuvaa</span>
          </button>

          <div
            className="user-profile-pill"
            title={`${user.name || user.email || ''} (${user.role}${user.isSuperAdmin ? ' • Superadmin' : ''})`}
          >
            <div className="user-avatar">
              <UserIcon size={14} />
            </div>
            <span className="user-name">{(user.name || user.email || '').split(' ')[0]}</span>
            <span className="user-role-tag">{user.role}</span>
          </div>

          <button
            type="button"
            className="btn-logout"
            onClick={logout}
            title="Kirjaudu ulos"
            aria-label="Logout"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </header>
  );
};
