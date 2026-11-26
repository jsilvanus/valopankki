import React, { useState } from 'react';
import type { Asset, Collection, FilterCategory, LibraryViewMode, UserProfile } from '../types.js';
import {
  Search,
  X,
  Sparkles,
  Filter,
  LayoutGrid,
  Rows3,
  ChevronDown,
  ChevronRight,
  Folder,
  Download,
  Edit2,
  Lock,
  Package,
} from 'lucide-react';

interface MediaLibraryViewProps {
  assets: Asset[];
  collections: Collection[];
  currentUser: UserProfile;
  onSelectAsset: (asset: Asset) => void;
  onOpenUpload: () => void;
  viewMode: LibraryViewMode;
  onToggleViewMode: (mode: LibraryViewMode) => void;
  onExportValoBundle: (assets: Asset[], title: string) => void;
  onEditCollectionName: (collectionId: string, newName: string) => void;
}

export const MediaLibraryView: React.FC<MediaLibraryViewProps> = ({
  assets,
  collections,
  currentUser,
  onSelectAsset,
  viewMode,
  onToggleViewMode,
  onExportValoBundle,
  onEditCollectionName,
}) => {
  const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedCollections, setCollapsedCollections] = useState<Record<string, boolean>>({});

  // Exclude personal-only assets from public parish library
  const publicAssets = assets.filter((a) => !a.isPersonal);

  // Toggle collapse state
  const toggleCollapse = (collectionId: string) => {
    setCollapsedCollections((prev) => ({
      ...prev,
      [collectionId]: !prev[collectionId],
    }));
  };

  // Filter single asset against query and format
  const filterAsset = (asset: Asset) => {
    if (activeFilter === 'svg' && asset.format !== 'svg') return false;
    if (activeFilter === 'png' && asset.format !== 'png') return false;
    if (
      activeFilter === 'photo' &&
      asset.kind !== 'photo' &&
      !['jpeg', 'webp'].includes(asset.format)
    )
      return false;
    if (activeFilter === 'symbol' && asset.kind !== 'symbol') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = asset.title.toLowerCase().includes(q);
      const matchDesc = asset.description?.toLowerCase().includes(q) ?? false;
      const matchTags = asset.tags.some((t) => t.toLowerCase().includes(q));
      const matchPhotographer = asset.photographer?.toLowerCase().includes(q) ?? false;
      if (!matchTitle && !matchDesc && !matchTags && !matchPhotographer) return false;
    }

    return true;
  };

  // Group assets by collection
  const collectionGroups = collections.map((col) => {
    const colAssets = publicAssets.filter(
      (a) => col.assetIds?.includes(a.id) || a.tags.includes(col.id),
    );
    const visible = colAssets.filter(filterAsset);
    const canEdit =
      currentUser.role === 'admin' ||
      currentUser.isSuperAdmin ||
      (col.ownerId && col.ownerId === currentUser.id);

    return {
      collection: col,
      assets: visible,
      totalCount: colAssets.length,
      canEdit,
    };
  });

  // Assets not bound to explicit collections (or freshly imported)
  const allGroupedIds = new Set(collections.flatMap((c) => c.assetIds || []));
  const generalAssets = publicAssets.filter((a) => !allGroupedIds.has(a.id)).filter(filterAsset);

  return (
    <div className="library-workspace">
      {/* Top Header Row with Export and View Toggle */}
      <div className="section-header-row">
        <div>
          <h2>Seurakunnan mediakirjasto</h2>
          <p>
            Kokoelmat ovat seurakunnan sisäisesti työntekijöiden ja Canvan käytettävissä. Jokaisella
            kokoelmalla on vastuuomistaja, jolla on muokkausoikeudet.
          </p>
        </div>

        <div className="header-action-pills">
          {/* Quick .valo bundle export of entire visible library */}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              onExportValoBundle(publicAssets, 'Riihimäen seurakunta — Kaikki aineistot')
            }
            title="Vie koko kirjasto .valo-pakettina manifestin kanssa"
          >
            <Package size={15} />
            <span>Vie .valo-paketti</span>
          </button>

          {/* View mode toggle */}
          <div className="view-mode-pill">
            <button
              type="button"
              className={`view-mode-btn ${viewMode === 'cards' ? 'active' : ''}`}
              onClick={() => onToggleViewMode('cards')}
              title="Korttinäkymä"
            >
              <LayoutGrid size={15} />
              <span>Kortit</span>
            </button>
            <button
              type="button"
              className={`view-mode-btn ${viewMode === 'compact' ? 'active' : ''}`}
              onClick={() => onToggleViewMode('compact')}
              title="Kompakti ImageHost-ruudukko"
            >
              <Rows3 size={15} />
              <span>Ruudukko</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter and search bar */}
      <div className="library-controls">
        <div className="filter-chips-row">
          <span className="filter-label">
            <Filter size={14} /> Suodata:
          </span>

          <button
            type="button"
            className={`chip-button ${activeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setActiveFilter('all')}
          >
            Kaikki ({publicAssets.length})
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
            Symbolit &amp; Ikonit
          </button>
        </div>

        <div className="search-bar-row">
          <div className="search-input-wrap">
            <Search size={18} className="search-icon-pos" />
            <input
              type="text"
              placeholder="Hae asetteja otsikolla, kuvaajalla, tagilla tai kuvauksella..."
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

      {/* Collapsible Collections Sections */}
      <div className="collections-container">
        {collectionGroups.map(({ collection, assets: colAssets, canEdit }) => {
          const isCollapsed = !!collapsedCollections[collection.id];

          return (
            <section key={collection.id} className="collapsible-collection-card">
              {/* Collection Header Bar */}
              <div
                className="collection-header-row"
                onClick={() => toggleCollapse(collection.id)}
                role="button"
                tabIndex={0}
              >
                <div className="collection-title-wrap">
                  <span className="collapse-icon">
                    {isCollapsed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                  </span>
                  <Folder size={20} className="collection-icon" />
                  <div className="collection-meta">
                    <h3 className="collection-name">{collection.name}</h3>
                    <div className="collection-submeta">
                      <span>{colAssets.length} kohdetta</span>
                      <span>•</span>
                      <span className="owner-badge" title="Kokoelman omistaja">
                        👤 Omistaja: <strong>{collection.ownerName || 'Viestintätiimi'}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Collection Actions */}
                <div className="collection-actions" onClick={(e) => e.stopPropagation()}>
                  {/* Export only this collection as .valo package */}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onExportValoBundle(colAssets, collection.name)}
                    title={`Vie kokoelma "${collection.name}" .valo-pakettina`}
                  >
                    <Download size={14} />
                    <span>Lataa .valo</span>
                  </button>

                  {canEdit ? (
                    <button
                      type="button"
                      className="btn btn-ghost-edit btn-sm"
                      onClick={() => {
                        const newName = prompt('Muokkaa kokoelman nimeä:', collection.name);
                        if (newName && newName.trim()) {
                          onEditCollectionName(collection.id, newName.trim());
                        }
                      }}
                      title="Muokkaa kokoelman nimeä (Omistaja)"
                    >
                      <Edit2 size={14} />
                      <span>Muokkaa</span>
                    </button>
                  ) : (
                    <span className="badge-readonly" title="Vain katseluoikeus (omistaja muokkaa)">
                      <Lock size={12} /> Katselu
                    </span>
                  )}
                </div>
              </div>

              {/* Collection Body (Assets Grid) */}
              {!isCollapsed && (
                <div className="collection-body">
                  {colAssets.length === 0 ? (
                    <div className="empty-collection-note">
                      <span>Tässä kokoelmassa ei ole hakua vastaavia aineistoja.</span>
                    </div>
                  ) : viewMode === 'compact' ? (
                    <div className="imagehost-compact-grid">
                      {colAssets.map((asset) => (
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
                            <span className="format-badge">{asset.format.toUpperCase()}</span>
                            {asset.isBrandAsset && (
                              <span className="brand-dot" title="Virallinen brändiasetti">
                                ★
                              </span>
                            )}
                          </div>
                          <div className="thumb-caption">
                            <span className="thumb-title" title={asset.title}>
                              {asset.title}
                            </span>
                            {asset.photographer && (
                              <span className="thumb-author">📷 {asset.photographer}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="media-grid">
                      {colAssets.map((asset) => (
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
                                <Sparkles
                                  size={11}
                                  style={{ display: 'inline', marginRight: '2px' }}
                                />{' '}
                                Brändi
                              </span>
                            )}
                            <img
                              src={asset.previewUrl}
                              alt={asset.title}
                              className="media-card-img"
                            />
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

                            {asset.photographer && (
                              <div className="photographer-tag">
                                <span>
                                  📷 Kuvaaja: <strong>{asset.photographer}</strong>
                                </span>
                              </div>
                            )}

                            <div className="tags-row">
                              {asset.tags.slice(0, 3).map((tag) => (
                                <span key={tag} className="tag-pill">
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}

        {/* General / Uncategorized & Newly Dropped Assets */}
        {generalAssets.length > 0 && (
          <section className="collapsible-collection-card">
            <div
              className="collection-header-row"
              onClick={() => toggleCollapse('col-general')}
              role="button"
              tabIndex={0}
            >
              <div className="collection-title-wrap">
                <span className="collapse-icon">
                  {collapsedCollections['col-general'] ? (
                    <ChevronRight size={18} />
                  ) : (
                    <ChevronDown size={18} />
                  )}
                </span>
                <Folder
                  size={20}
                  className="collection-icon"
                  style={{ color: 'var(--color-gold)' }}
                />
                <div className="collection-meta">
                  <h3 className="collection-name">Yleiset ja tuodut logot (.valo)</h3>
                  <div className="collection-submeta">
                    <span>{generalAssets.length} kohdetta</span>
                    <span>•</span>
                    <span className="owner-badge">Pääylläpito</span>
                  </div>
                </div>
              </div>

              <div className="collection-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onExportValoBundle(generalAssets, 'Riihimäki — Tuodut aineistot')}
                >
                  <Download size={14} />
                  <span>Lataa .valo</span>
                </button>
              </div>
            </div>

            {!collapsedCollections['col-general'] && (
              <div className="collection-body">
                {viewMode === 'compact' ? (
                  <div className="imagehost-compact-grid">
                    {generalAssets.map((asset) => (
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
                          <span className="format-badge">{asset.format.toUpperCase()}</span>
                          {asset.isBrandAsset && (
                            <span className="brand-dot" title="Virallinen brändiasetti">
                              ★
                            </span>
                          )}
                        </div>
                        <div className="thumb-caption">
                          <span className="thumb-title" title={asset.title}>
                            {asset.title}
                          </span>
                          {asset.photographer && (
                            <span className="thumb-author">📷 {asset.photographer}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="media-grid">
                    {generalAssets.map((asset) => (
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
                              <Sparkles
                                size={11}
                                style={{ display: 'inline', marginRight: '2px' }}
                              />{' '}
                              Brändi
                            </span>
                          )}
                          <img
                            src={asset.previewUrl}
                            alt={asset.title}
                            className="media-card-img"
                          />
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

                          {asset.photographer && (
                            <div className="photographer-tag">
                              <span>
                                📷 Kuvaaja: <strong>{asset.photographer}</strong>
                              </span>
                            </div>
                          )}

                          <div className="tags-row">
                            {asset.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="tag-pill">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
