import React, { useState } from 'react';
import type { Asset, FilterCategory } from '../types.js';
import { Search, X, Image as ImageIcon, Sparkles, Filter } from 'lucide-react';

interface MediaLibraryViewProps {
  assets: Asset[];
  onSelectAsset: (asset: Asset) => void;
  onOpenUpload: () => void;
}

export const MediaLibraryView: React.FC<MediaLibraryViewProps> = ({
  assets,
  onSelectAsset,
  onOpenUpload,
}) => {
  const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Filtering logic
  const filteredAssets = assets.filter((asset) => {
    // 1. Format / category filter
    if (activeFilter === 'svg' && asset.format !== 'svg') return false;
    if (activeFilter === 'png' && asset.format !== 'png') return false;
    if (
      activeFilter === 'photo' &&
      asset.kind !== 'photo' &&
      !['jpeg', 'webp'].includes(asset.format)
    )
      return false;
    if (activeFilter === 'symbol' && asset.kind !== 'symbol') return false;

    // 2. Search query filter (title, description, tags)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = asset.title.toLowerCase().includes(q);
      const matchDesc = asset.description?.toLowerCase().includes(q) ?? false;
      const matchTags = asset.tags.some((t) => t.toLowerCase().includes(q));
      if (!matchTitle && !matchDesc && !matchTags) return false;
    }

    return true;
  });

  return (
    <div>
      <div className="section-header">
        <h2>Seurakunnan mediakirjasto</h2>
        <p>
          Selaa, etsi ja lataa hyväksyttyjä kuvia, grafiikoita ja Canvan valmiita aineistoja (
          {assets.length} kohdetta).
        </p>
      </div>

      {/* Controls: Filter chips and Live Search */}
      <div className="library-controls">
        <div className="filter-chips-row">
          <span
            style={{
              fontSize: '0.8rem',
              fontWeight: 600,
              color: 'var(--color-text-muted)',
              marginRight: '0.25rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <Filter size={14} /> Suodata:
          </span>

          <button
            type="button"
            className={`chip-button ${activeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setActiveFilter('all')}
          >
            Kaikki ({assets.length})
          </button>

          <button
            type="button"
            className={`chip-button ${activeFilter === 'svg' ? 'active' : ''}`}
            onClick={() => setActiveFilter('svg')}
          >
            Vektorit (SVG)
          </button>

          <button
            type="button"
            className={`chip-button ${activeFilter === 'png' ? 'active' : ''}`}
            onClick={() => setActiveFilter('png')}
          >
            Läpinäkyvät (PNG)
          </button>

          <button
            type="button"
            className={`chip-button ${activeFilter === 'photo' ? 'active' : ''}`}
            onClick={() => setActiveFilter('photo')}
          >
            Valokuvat (JPEG/WebP)
          </button>

          <button
            type="button"
            className={`chip-button ${activeFilter === 'symbol' ? 'active' : ''}`}
            onClick={() => setActiveFilter('symbol')}
          >
            Symbolit
          </button>
        </div>

        <div className="search-bar-row">
          <div className="search-input-wrap">
            <Search size={18} className="search-icon-pos" />
            <input
              type="text"
              placeholder="Hae asetteja otsikolla, tagilla tai kuvauksella (esim. logo, adventti, kirkko, risti)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearchQuery('')}
                title="Tyhjennä haku"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Grid of assets */}
      {filteredAssets.length === 0 ? (
        <div className="empty-state">
          <ImageIcon className="empty-state-icon" />
          <h3>Ei hakutuloksia</h3>
          <p>Kokeile toista hakusanaa tai suodatinta, tai lataa uusi tiedosto kirjastoon.</p>
          <button type="button" className="btn btn-primary" onClick={onOpenUpload}>
            + Lataa uusi media
          </button>
        </div>
      ) : (
        <div className="media-grid">
          {filteredAssets.map((asset) => (
            <div
              key={asset.id}
              className="media-card"
              onClick={() => onSelectAsset(asset)}
              title="Avaa mediatietoikkuna"
            >
              <div className="media-card-thumb">
                <span className="card-badge-top-left">{asset.format}</span>
                {asset.isBrandAsset && (
                  <span
                    className="card-badge-top-right"
                    title="Virallinen seurakunnan brändiasetti"
                  >
                    <Sparkles size={11} style={{ display: 'inline', marginRight: '2px' }} /> Brändi
                  </span>
                )}
                <img src={asset.previewUrl} alt={asset.title} className="media-card-img" />
              </div>

              <div className="media-card-content">
                <h4 className="media-card-title">{asset.title}</h4>
                <div className="media-card-meta">
                  <span>
                    {asset.width && asset.height
                      ? `${asset.width} × ${asset.height} px`
                      : asset.aspectRatio || 'Vektori'}
                  </span>
                  <span>•</span>
                  <span>{Math.round(Number(asset.fileSizeBytes || 0) / 1024)} KB</span>
                </div>

                <div className="tags-row">
                  {asset.tags.slice(0, 3).map((tag) => (
                    <span key={tag} className="tag-pill">
                      #{tag}
                    </span>
                  ))}
                  {asset.tags.length > 3 && (
                    <span className="tag-pill">+{asset.tags.length - 3}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
