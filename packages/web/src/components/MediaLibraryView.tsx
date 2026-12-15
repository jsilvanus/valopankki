import React, { useEffect, useState } from 'react';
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
import { InfoDialog } from './InfoDialog.js';
import {
  changeCollectionOwner,
  fetchProfileCard,
  fetchStaffMembers,
  type DirectoryProfileApi,
} from '../api.js';
import {
  fetchLiveResourceSpaceResources,
  fetchResourceSpaceLinks,
  type LiveResourceSpaceResource,
} from '../api.js';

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
  onCreateCollection: (input: { name: string }) => Promise<void>;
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
  onCreateCollection,
}) => {
  const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
  const [profileCard, setProfileCard] = useState<DirectoryProfileApi | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [ownerDialogFor, setOwnerDialogFor] = useState<string | null>(null);
  const [staff, setStaff] = useState<DirectoryProfileApi[]>([]);
  const [ownerChoice, setOwnerChoice] = useState('');
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [newCollectionOpen, setNewCollectionOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [newCollectionBusy, setNewCollectionBusy] = useState(false);
  const [newCollectionError, setNewCollectionError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [filterDialogOpen, setFilterDialogOpen] = useState(false);
  const [liveResources, setLiveResources] = useState<LiveResourceSpaceResource[]>([]);
  const [collapsedCollections, setCollapsedCollections] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let cancelled = false;
    fetchResourceSpaceLinks()
      .then(async (links) =>
        Promise.all(
          links
            .filter((link) => link.mode === 'live')
            .map((link) => fetchLiveResourceSpaceResources(link.id, debouncedSearchQuery, 0, 24)),
        ),
      )
      .then((groups) => {
        if (!cancelled) {
          setLiveResources(groups.flatMap((group) => group.items));
        }
      })
      .catch(() => {
        if (!cancelled) setLiveResources([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeFilter, debouncedSearchQuery]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [searchQuery]);
  // Exclude personal-only assets from public parish library
  const liveAssets: Asset[] = liveResources.map((resource) => ({
    id: `live-resource-${resource.ref}`,
    title: resource.title,
    description: 'Live-linkki ResourceSpace-järjestelmään',
    format:
      resource.fileExtension === 'svg'
        ? 'svg'
        : resource.fileExtension === 'png'
          ? 'png'
          : resource.fileExtension === 'webp'
            ? 'webp'
            : 'jpeg',
    kind: resource.fileExtension === 'svg' ? 'logo' : 'photo',
    mimeType:
      resource.fileExtension === 'svg'
        ? 'image/svg+xml'
        : resource.fileExtension === 'png'
          ? 'image/png'
          : 'image/jpeg',
    fileName: `${resource.title}.${resource.fileExtension || 'jpg'}`,
    fileSizeBytes: '0',
    isBrandAsset: false,
    isPersonal: false,
    tags: ['live-resource-space'],
    status: 'published',
    createdAt: new Date().toISOString(),
    previewUrl: resource.previewUrl,
  }));
  const publicAssets = [...assets.filter((a) => !a.isPersonal), ...liveAssets];
  const manuallyGroupedIds = new Set(
    collections.flatMap((collection) => collection.assetIds || []),
  );
  const automaticCollections: Collection[] = [
    {
      id: 'auto-live-resourcespace',
      name: 'Live ResourceSpace',
      type: 'curated',
      description: 'Suoraan etä-ResourceSpacen live-linkkien kautta haettavat aineistot.',
      assetIds: liveAssets.map((asset) => asset.id),
    },
    {
      id: 'auto-logos',
      name: 'Logot',
      type: 'brand_kit',
      description: 'Logot ja viralliset tunnukset.',
      assetIds: publicAssets
        .filter(
          (asset) =>
            !manuallyGroupedIds.has(asset.id) &&
            (asset.kind === 'logo' ||
              asset.format === 'svg' ||
              asset.tags.some((tag) => /logo|tunnus/i.test(tag))),
        )
        .map((asset) => asset.id),
    },
    {
      id: 'auto-pictograms',
      name: 'Piktogrammit',
      type: 'symbol',
      description: 'Animoimattomat piktogrammit ja symbolit.',
      assetIds: publicAssets
        .filter(
          (asset) =>
            !manuallyGroupedIds.has(asset.id) &&
            asset.kind === 'symbol' &&
            !/anim|gif|apng|video/i.test(
              `${asset.title} ${asset.fileName} ${asset.tags.join(' ')}`,
            ),
        )
        .map((asset) => asset.id),
    },
    {
      id: 'auto-animated-pictograms',
      name: 'Animoidut piktogrammit',
      type: 'symbol',
      description: 'Piktogrammit ja grafiikat, joihin sisältyy animaatio.',
      assetIds: publicAssets
        .filter(
          (asset) =>
            !manuallyGroupedIds.has(asset.id) &&
            asset.kind === 'symbol' &&
            /anim|gif|apng|video/i.test(`${asset.title} ${asset.fileName} ${asset.tags.join(' ')}`),
        )
        .map((asset) => asset.id),
    },
    {
      id: 'auto-backgrounds',
      name: 'Taustat',
      type: 'graphic',
      description: 'Taustakuviot ja graafiset taustat.',
      assetIds: publicAssets
        .filter(
          (asset) =>
            !manuallyGroupedIds.has(asset.id) &&
            /tausta|background/i.test(`${asset.title} ${asset.fileName} ${asset.tags.join(' ')}`),
        )
        .map((asset) => asset.id),
    },
    {
      id: 'auto-photos',
      name: 'Valokuvat',
      type: 'curated',
      description: 'Valokuvat ja toimintaympäristöt.',
      assetIds: publicAssets
        .filter((asset) => !manuallyGroupedIds.has(asset.id) && asset.kind === 'photo')
        .map((asset) => asset.id),
    },
  ].filter((collection) => (collection.assetIds?.length ?? 0) > 0);
  const visibleCollections = [...collections, ...automaticCollections];

  // Toggle collapse state
  const toggleCollapse = (collectionId: string) => {
    setCollapsedCollections((prev) => ({
      ...prev,
      [collectionId]: !prev[collectionId],
    }));
  };

  // Filter single asset against query and format
  const filterAsset = (asset: Asset) => {
    if (activeFilter === 'live' && !asset.tags.includes('live-resource-space')) return false;
    if (activeFilter === 'svg' && asset.format !== 'svg') return false;
    if (activeFilter === 'png' && asset.format !== 'png') return false;
    if (
      activeFilter === 'photo' &&
      asset.kind !== 'photo' &&
      !['jpeg', 'webp'].includes(asset.format)
    )
      return false;
    if (activeFilter === 'symbol' && asset.kind !== 'symbol') return false;

    if (debouncedSearchQuery.trim()) {
      const q = debouncedSearchQuery.toLowerCase();
      const matchTitle = asset.title.toLowerCase().includes(q);
      const matchDesc = asset.description?.toLowerCase().includes(q) ?? false;
      const matchTags = asset.tags.some((t) => t.toLowerCase().includes(q));
      const matchPhotographer = asset.photographer?.toLowerCase().includes(q) ?? false;
      if (!matchTitle && !matchDesc && !matchTags && !matchPhotographer) return false;
    }

    return true;
  };

  // Group assets by collection
  const collectionGroups = visibleCollections.map((col) => {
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
  const allGroupedIds = new Set(visibleCollections.flatMap((c) => c.assetIds || []));
  const generalAssets = publicAssets.filter((a) => !allGroupedIds.has(a.id)).filter(filterAsset);

  return (
    <div className="library-workspace">
      {profileError && (
        <p className="new-collection-error" role="alert">
          {profileError}
        </p>
      )}

      {profileCard && (
        <div className="profile-card-overlay" role="dialog" aria-label="Profiilikortti">
          <div className="profile-card">
            <h3>{profileCard.name}</h3>
            {profileCard.title && <p>{profileCard.title}</p>}
            {profileCard.email && <p>✉ {profileCard.email}</p>}
            {profileCard.phone_number && <p>☎ {profileCard.phone_number}</p>}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setProfileCard(null)}
            >
              Sulje
            </button>
          </div>
        </div>
      )}

      {ownerDialogFor && (
        <div className="profile-card-overlay" role="dialog" aria-label="Vaihda omistaja">
          <div className="profile-card">
            <h3>Vaihda omistaja</h3>
            {ownerError && (
              <p className="new-collection-error" role="alert">
                {ownerError}
              </p>
            )}
            <label className="new-collection-field">
              <span>Uusi omistaja</span>
              <select value={ownerChoice} onChange={(e) => setOwnerChoice(e.target.value)}>
                <option value="">Valitse henkilö</option>
                {staff.map((m) => (
                  <option key={m.sub} value={m.sub}>
                    {m.name}
                    {m.title ? ` (${m.title})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <div className="new-collection-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!ownerChoice}
                onClick={async () => {
                  try {
                    await changeCollectionOwner(ownerDialogFor, ownerChoice);
                    setOwnerDialogFor(null);
                    window.location.reload();
                  } catch (err: unknown) {
                    setOwnerError(err instanceof Error ? err.message : String(err));
                  }
                }}
              >
                Tallenna
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setOwnerDialogFor(null)}
              >
                Peruuta
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Top Header Row with Export and View Toggle */}
      <div className="section-header-row">
        <div>
          <div className="section-heading-with-info">
            <h2>Seurakunnan mediakirjasto</h2>
            <InfoDialog label="Tietoa mediakirjastosta">
              Kokoelmat ovat seurakunnan sisäisesti työntekijöiden ja Canvan käytettävissä.
              Jokaisella kokoelmalla on vastuuomistaja, jolla on muokkausoikeudet.
            </InfoDialog>
          </div>
        </div>

        <div className="header-action-pills">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setNewCollectionOpen((open) => !open)}
            aria-expanded={newCollectionOpen}
          >
            <Folder size={15} />
            <span className="desktop-label">+ Uusi kokoelma</span>
          </button>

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
            <span className="desktop-label">.valo</span>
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
        <div className="search-bar-row">
          <div className="search-input-wrap">
            <Search size={18} className="search-icon-pos" />
            <input
              type="text"
              placeholder="Hae aineistoa otsikolla, kuvaajalla, tagilla tai kuvauksella..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => {
                  setSearchQuery('');
                  setDebouncedSearchQuery('');
                }}
                title="Tyhjennä haku"
                aria-label="Tyhjennä haku"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="filter-dialog-trigger"
            onClick={() => setFilterDialogOpen(true)}
            title="Valitse suodattimet"
            aria-label="Valitse suodattimet"
          >
            <Filter size={18} />
            {activeFilter !== 'all' && <span className="filter-active-dot" />}
          </button>
        </div>
      </div>

      {filterDialogOpen && (
        <div
          className="info-dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFilterDialogOpen(false);
          }}
        >
          <div className="info-dialog filter-dialog" role="dialog" aria-modal="true">
            <div className="info-dialog-header">
              <h3>Suodattimet</h3>
              <button
                type="button"
                className="info-dialog-close"
                aria-label="Sulje suodattimet"
                onClick={() => setFilterDialogOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="filter-dialog-options">
              {(
                [
                  ['all', `Kaikki (${publicAssets.length})`],
                  ['svg', 'Vektorit (SVG)'],
                  ['png', 'Läpinäkyvät (PNG)'],
                  ['photo', 'Valokuvat (JPEG/WebP)'],
                  ['symbol', 'Symbolit ja ikonit'],
                  ['live', 'Live ResourceSpace'],
                ] as [FilterCategory, string][]
              ).map(([filter, label]) => (
                <button
                  type="button"
                  key={filter}
                  className={`filter-dialog-option ${activeFilter === filter ? 'active' : ''}`}
                  onClick={() => setActiveFilter(filter)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="filter-dialog-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setActiveFilter('all')}
              >
                Tyhjennä
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setFilterDialogOpen(false)}
              >
                Näytä
              </button>
            </div>
          </div>
        </div>
      )}

      {newCollectionOpen && (
        <form
          className="new-collection-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const name = newCollectionName.trim();
            if (!name) {
              setNewCollectionError('Anna kokoelmalle nimi.');
              return;
            }
            setNewCollectionBusy(true);
            setNewCollectionError(null);
            try {
              await onCreateCollection({ name });
              setNewCollectionName('');
              setNewCollectionOpen(false);
            } catch (err: unknown) {
              setNewCollectionError(err instanceof Error ? err.message : String(err));
            } finally {
              setNewCollectionBusy(false);
            }
          }}
        >
          <label className="new-collection-field">
            <span>Kokoelman nimi</span>
            <input
              type="text"
              value={newCollectionName}
              maxLength={120}
              onChange={(e) => setNewCollectionName(e.target.value)}
              autoFocus
            />
          </label>
          {newCollectionError && (
            <p className="new-collection-error" role="alert">
              {newCollectionError}
            </p>
          )}
          <div className="new-collection-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={newCollectionBusy}>
              Luo kokoelma
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setNewCollectionOpen(false)}
            >
              Peruuta
            </button>
          </div>
        </form>
      )}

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
                    <div className="collection-name-row">
                      <h3 className="collection-name">{collection.name}</h3>
                      {collection.description && (
                        <InfoDialog
                          label={`${collection.name}: kuvaus`}
                          className="collection-info-trigger"
                        >
                          {collection.description}
                        </InfoDialog>
                      )}
                    </div>
                    <div className="collection-submeta">
                      <span>{colAssets.length} kohdetta</span>
                      <span>•</span>
                      <span className="owner-badge" title="Kokoelman omistaja">
                        👤 Omistaja:{' '}
                        {collection.ownerSub ? (
                          <button
                            type="button"
                            className="owner-name-link"
                            onClick={async () => {
                              setProfileError(null);
                              try {
                                setProfileCard(await fetchProfileCard(collection.ownerSub!));
                              } catch (err: unknown) {
                                setProfileError(err instanceof Error ? err.message : String(err));
                              }
                            }}
                          >
                            <strong>{collection.ownerName || 'Viestintätiimi'}</strong>
                          </button>
                        ) : (
                          <strong>{collection.ownerName || 'Viestintätiimi'}</strong>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm owner-change-btn"
                            onClick={async () => {
                              setOwnerError(null);
                              setOwnerChoice(collection.ownerSub ?? '');
                              setOwnerDialogFor(collection.id);
                              try {
                                setStaff(await fetchStaffMembers());
                              } catch (err: unknown) {
                                setOwnerError(err instanceof Error ? err.message : String(err));
                              }
                            }}
                          >
                            Vaihda omistaja
                          </button>
                        )}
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
                    <span className="desktop-label">Lataa .valo</span>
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
                              <span className="brand-dot" title="Virallinen bränditiedosto">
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
                                title="Virallinen seurakunnan bränditiedosto"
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
                  title="Vie tuodut aineistot .valo-pakettina"
                >
                  <Download size={14} />
                  <span className="desktop-label">Lataa .valo</span>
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
                            <span className="brand-dot" title="Virallinen bränditiedosto">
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
                              title="Virallinen seurakunnan bränditiedosto"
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
