import React from 'react';
import { Upload, Trash2, Share2, Camera, Folder, Clock, RotateCcw } from 'lucide-react';
import type { Asset, PersonalGroup, LibraryViewMode } from '../types.js';

interface OmatViewProps {
  groups: PersonalGroup[];
  activeGroupId: string | null;
  onSelectGroup: (groupId: string) => void;
  assets: Asset[];
  viewMode: LibraryViewMode;
  onToggleViewMode: (mode: LibraryViewMode) => void;
  showDeleted: boolean;
  onToggleShowDeleted: (show: boolean) => void;
  onUpdateGroupRetention: (groupId: string, retentionHours: number) => void;
  onRestoreAsset: (asset: Asset) => void;
  onSelectAsset: (asset: Asset) => void;
  onPublishToLibrary: (asset: Asset) => void;
  onDeleteAsset: (id: string) => void;
  onCreateGroup: () => void;
  onOpenUpload: () => void;
}

export const OmatView: React.FC<OmatViewProps> = ({
  groups,
  activeGroupId,
  onSelectGroup,
  assets,
  viewMode,
  onToggleViewMode,
  showDeleted,
  onToggleShowDeleted,
  onUpdateGroupRetention,
  onRestoreAsset,
  onSelectAsset,
  onPublishToLibrary,
  onDeleteAsset,
  onCreateGroup,
  onOpenUpload,
}) => {
  const activeGroup = groups.find((g) => g.id === activeGroupId) || groups[0];
  const groupAssets = assets.filter(
    (a) =>
      a.isPersonal &&
      (!activeGroupId || a.personalGroupId === activeGroupId) &&
      (showDeleted ? true : a.status !== 'pending_deletion'),
  );

  return (
    <div className="omat-workspace">
      {/* Group bar and View Switcher */}
      <section className="omat-controls-card">
        <div className="groups-scroll-list">
          {groups.map((grp) => {
            const count = assets.filter((a) => a.isPersonal && a.personalGroupId === grp.id).length;
            const isActive = grp.id === activeGroupId;
            return (
              <button
                key={grp.id}
                type="button"
                className={`group-chip ${isActive ? 'active' : ''}`}
                onClick={() => onSelectGroup(grp.id)}
              >
                <Folder size={16} />
                <span className="group-name">{grp.name}</span>
                <span className="group-count">{count}</span>
              </button>
            );
          })}
          <button
            type="button"
            className="group-chip-add"
            onClick={onCreateGroup}
            title="Luo uusi oma kansio"
          >
            + Uusi kansio
          </button>
        </div>

        <div className="view-mode-toggles">
          {activeGroup && (
            <label
              className="view-mode-btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              title="Kansion oletussäilytysaika"
            >
              <Clock size={14} />
              <select
                aria-label="Kansion säilytysaika"
                value={activeGroup.retentionHours}
                onChange={(e) => onUpdateGroupRetention(activeGroup.id, Number(e.target.value))}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  font: 'inherit',
                }}
              >
                <option value={24}>24 h</option>
                <option value={72}>72 h (3 pv)</option>
                <option value={168}>168 h (7 pv)</option>
                <option value={720}>720 h (30 pv)</option>
              </select>
            </label>
          )}
          <button
            type="button"
            className={`view-mode-btn ${showDeleted ? 'active' : ''}`}
            onClick={() => onToggleShowDeleted(!showDeleted)}
            title="Näytä vanhentuneet ja piilotetut kuvat"
          >
            {showDeleted ? 'Piilota poistetut' : 'Näytä poistetut'}
          </button>
          <button
            type="button"
            className={`view-mode-btn ${viewMode === 'cards' ? 'active' : ''}`}
            onClick={() => onToggleViewMode('cards')}
            title="Korttinäkymä"
          >
            Kortit
          </button>
          <button
            type="button"
            className={`view-mode-btn ${viewMode === 'compact' ? 'active' : ''}`}
            onClick={() => onToggleViewMode('compact')}
            title="Kompakti ImageHost-ruudukko"
          >
            Ruudukko
          </button>
        </div>
      </section>

      {/* Info notice about publishing to church library */}
      <div className="omat-info-banner">
        <span>
          📸 <strong>Omat kuvat ja pikakuvat:</strong> Täällä olevat kuvat ovat vain omassa
          käytössäsi. Voit siirtää minkä tahansa kuvan seurakunnan yhteiseen Mediakirjastoon yhdellä
          klikillä — kuvaajan nimi ja kameratiedot säilyvät metatiedoissa!
        </span>
      </div>

      {/* Photos Listing */}
      {groupAssets.length === 0 ? (
        <div className="empty-state-card">
          <Camera size={48} style={{ color: 'var(--color-navy-muted)', marginBottom: '1rem' }} />
          <h3>Ei vielä kuvia tässä kansiossa</h3>
          <p>Käytä alapalkin laukaisinta tai nappaa kuva kamerallasi.</p>
          <button type="button" className="btn btn-primary" onClick={onOpenUpload}>
            <Upload size={16} />
            <span>Lataa tiedostoja</span>
          </button>
        </div>
      ) : viewMode === 'compact' ? (
        /* ImageHost style compact photo grid with 3-digit numbering */
        <div className="imagehost-compact-grid">
          {groupAssets.map((asset) => (
            <div
              key={asset.id}
              className="imagehost-thumb-card"
              onClick={() => onSelectAsset(asset)}
            >
              <div className="thumb-wrapper">
                <img
                  src={asset.previewUrl || '/placeholder.png'}
                  alt={asset.title}
                  loading="lazy"
                />
                <span className="seq-badge">#{asset.sequenceNumber || '001'}</span>
              </div>
              <div className="thumb-caption">
                <span className="thumb-title" title={asset.title}>
                  {asset.title}
                </span>
                <button
                  type="button"
                  className="quick-publish-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPublishToLibrary(asset);
                  }}
                  title="Siirrä seurakunnan Mediakirjastoon"
                >
                  <Share2 size={13} />
                  <span>Kirjastoon</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Rich cards view */
        <div className="assets-grid">
          {groupAssets.map((asset) => (
            <article key={asset.id} className="asset-card" onClick={() => onSelectAsset(asset)}>
              <div className="asset-card-media">
                <img
                  src={asset.previewUrl || '/placeholder.png'}
                  alt={asset.title}
                  loading="lazy"
                />
                <span className="badge-format">{asset.format.toUpperCase()}</span>
                {asset.sequenceNumber && <span className="badge-seq">#{asset.sequenceNumber}</span>}
              </div>
              <div className="asset-card-body">
                <h4 className="asset-card-title">{asset.title}</h4>
                <div className="asset-card-meta">
                  <span>{asset.photographer ? `Kuvaaja: ${asset.photographer}` : 'Oma kuva'}</span>
                  <span>{asset.width && asset.height ? `${asset.width}×${asset.height}` : ''}</span>
                </div>
                <div className="asset-card-actions">
                  {asset.status === 'pending_deletion' ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-gold"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRestoreAsset(asset);
                      }}
                      title="Palauta kuva takaisin aktiiviseksi"
                    >
                      <RotateCcw size={14} />
                      <span>Palauta (Vanhentunut)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-gold"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPublishToLibrary(asset);
                      }}
                      title="Siirrä seurakunnan Mediakirjastoon (kuvaajatieto säilyy)"
                    >
                      <Share2 size={14} />
                      <span>Siirrä Mediakirjastoon</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost-danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteAsset(asset.id);
                    }}
                    title="Poista kuva"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
