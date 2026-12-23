import React, { useState, useEffect, useCallback } from 'react';
import type {
  Asset,
  ActiveTab,
  LibraryViewMode,
  PersonalGroup,
  Collection,
  UserProfile,
} from './types.js';
import {
  fetchAssets,
  fetchPersonalGroups,
  createPersonalGroup,
  updatePersonalGroup,
  publishPersonalAsset,
  restorePersonalAsset,
  uploadAsset,
  deleteAsset,
  logCanvaUsage,
  createValopankkiCollection,
} from './api.js';
import { SAMPLE_ASSETS } from './sampleData.js';
import { CURRENT_USER, INITIAL_PERSONAL_GROUPS, PENDING_USER } from './samplePersonalData.js';
import { INITIAL_COLLECTIONS } from './sampleCollections.js';
import { exportValoBundle } from './utils/valoBundle.js';
import { Header } from './components/Header.js';
import { OmatView } from './components/OmatView.js';
import { MediaLibraryView } from './components/MediaLibraryView.js';
import { IlmeView } from './components/IlmeView.js';
import { HallintaView } from './components/HallintaView.js';
import { CaptureBar } from './components/CaptureBar.js';
import { CameraModal } from './components/CameraModal.js';
import { AssetDetailModal } from './components/AssetDetailModal.js';
import { UploadModal } from './components/UploadModal.js';
import { Check } from 'lucide-react';
import { fetchCurrentUser } from './api.js';

export function App() {
  // Navigation: Omat | Kirjasto | Ilme | Hallinta
  const [activeTab, setActiveTab] = useState<ActiveTab>('kirjasto');
  const [libraryViewMode, setLibraryViewMode] = useState<LibraryViewMode>('cards');
  const [omatViewMode, setOmatViewMode] = useState<LibraryViewMode>('cards');
  const [showDeletedPersonal, setShowDeletedPersonal] = useState(false);

  // User & personal groups
  const [currentUser, setCurrentUser] = useState<UserProfile>(PENDING_USER);
  // The name shown is the signed-in person's; the email stands in when the account has no name.
  const currentName = currentUser.name || currentUser.email || '';

  useEffect(() => {
    let cancelled = false;
    fetchCurrentUser()
      .then((me) => {
        if (!cancelled) setCurrentUser(me);
      })
      .catch((err: unknown) => {
        console.warn('Could not load the signed-in user:', err);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const [personalGroups, setPersonalGroups] = useState<PersonalGroup[]>(INITIAL_PERSONAL_GROUPS);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(
    INITIAL_PERSONAL_GROUPS[0]?.id || null,
  );
  const [collections, setCollections] = useState<Collection[]>(INITIAL_COLLECTIONS);

  // Asset data: merge sample assets with a few initial personal assets
  const [assets, setAssets] = useState<Asset[]>(() => {
    const personalSamples: Asset[] = [
      {
        id: 'asset-personal-001',
        title: 'Messun ehtoollispöytä',
        description: 'Kännykällä napattu valokuva sunnuntain messusta.',
        format: 'jpeg',
        kind: 'photo',
        mimeType: 'image/jpeg',
        fileName: 'ehtoollispyota.jpg',
        fileSizeBytes: '542000',
        width: 1920,
        height: 1080,
        isBrandAsset: false,
        isPersonal: true,
        personalGroupId: 'grp-general',
        photographer: CURRENT_USER.name,
        sequenceNumber: '001',
        tags: ['messu', 'ehtoollinen', 'kännykkäkuva'],
        status: 'published',
        createdAt: '2026-11-26T10:00:00Z',
        previewUrl:
          'https://images.unsplash.com/photo-1544427920-c49ccfb85579?w=800&auto=format&fit=crop&q=80',
      },
      {
        id: 'asset-personal-002',
        title: 'Nuorten iltatee ja hartaus',
        description: 'Nuortentilan sohvaryhmä ja kynttilät.',
        format: 'jpeg',
        kind: 'photo',
        mimeType: 'image/jpeg',
        fileName: 'nuortenilta.jpg',
        fileSizeBytes: '430000',
        width: 1920,
        height: 1280,
        isBrandAsset: false,
        isPersonal: true,
        personalGroupId: 'grp-general',
        photographer: CURRENT_USER.name,
        sequenceNumber: '002',
        tags: ['nuoret', 'hartaus', 'ilta'],
        status: 'published',
        createdAt: '2026-11-26T14:15:00Z',
        previewUrl:
          'https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=800&auto=format&fit=crop&q=80',
      },
    ];
    return [...personalSamples, ...SAMPLE_ASSETS];
  });

  // Modals state
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  // Load backend data if available
  const loadData = useCallback(async () => {
    try {
      const [sharedData, personalData, groupsData] = await Promise.all([
        fetchAssets({ isPersonal: false }),
        fetchAssets({ isPersonal: true, includeDeleted: showDeletedPersonal }),
        fetchPersonalGroups(),
      ]);

      if (groupsData.length > 0) {
        setPersonalGroups(groupsData);
        setActiveGroupId((prev) => prev || groupsData[0]?.id || null);
      }

      if (sharedData.items.length > 0 || personalData.items.length > 0) {
        setAssets([...personalData.items, ...sharedData.items]);
      }
    } catch (err) {
      console.warn('Using local sample data:', err);
    }
  }, [showDeletedPersonal]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    showToast(`${label} kopioitu: ${text}`);
  };

  const handleCopyColor = (hex: string) => {
    navigator.clipboard?.writeText(hex);
    setCopiedHex(hex);
    showToast(`Värikoodi ${hex} kopioitu leikepöydälle`);
    setTimeout(() => setCopiedHex(null), 2000);
  };

  const handleCanvaUse = (asset: Asset) => {
    logCanvaUsage(asset.id, asset.title, asset.format);
  };

  // Upload or Snap
  const handleUploadSubmit = async (formData: FormData): Promise<Asset> => {
    try {
      const newAsset = await uploadAsset(formData);
      setAssets((prev) => [newAsset, ...prev]);
      showToast(`Tiedosto "${newAsset.title}" tallennettu!`);
      return newAsset;
    } catch {
      // Local fallback creation
      const title = (formData.get('title') as string) || 'Uusi kuva';
      const isPersonal = formData.get('isPersonal') === 'true';
      const photographer = (formData.get('photographer') as string) || currentName;
      const created: Asset = {
        id: `asset-local-${Date.now()}`,
        title,
        format: 'jpeg',
        kind: 'photo',
        mimeType: 'image/jpeg',
        fileName: 'uusi-kuva.jpg',
        fileSizeBytes: '650000',
        width: 1920,
        height: 1080,
        isBrandAsset: formData.get('isBrandAsset') === 'true',
        isPersonal,
        personalGroupId: isPersonal ? activeGroupId || undefined : undefined,
        photographer,
        sequenceNumber: String(assets.filter((a) => a.isPersonal).length + 1).padStart(3, '0'),
        tags: ((formData.get('tags') as string) || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        status: 'published',
        createdAt: new Date().toISOString(),
        previewUrl:
          'https://images.unsplash.com/photo-1544427920-c49ccfb85579?w=800&auto=format&fit=crop&q=80',
      };
      setAssets((prev) => [created, ...prev]);
      showToast(`Tiedosto "${created.title}" lisätty!`);
      return created;
    }
  };

  // Move from Personal (Omat) to Public Media Library (Kirjasto)
  const handlePublishToLibrary = async (asset: Asset) => {
    try {
      const published = await publishPersonalAsset(asset.id);
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? published : a)));
    } catch {
      setAssets((prev) =>
        prev.map((a) =>
          a.id === asset.id
            ? {
                ...a,
                isPersonal: false,
                photographer: a.photographer || currentName,
              }
            : a,
        ),
      );
    }
    showToast(
      `Kuva "${asset.title}" siirretty seurakunnan Mediakirjastoon! Kuvaajatiedot säilytetty.`,
    );
  };

  const handleDeleteAsset = async (id: string) => {
    try {
      await deleteAsset(id);
    } catch {
      // Ignore if asset only exists in local sample state
    }
    setAssets((prev) => prev.filter((a) => a.id !== id));
    setSelectedAsset(null);
    showToast('Tiedosto poistettu onnistuneesti.');
  };

  // Shutter snap callback from live camera
  const handleCameraCapture = (blob: Blob) => {
    setIsLiveCameraOpen(false);
    const file = new File([blob], `shutter-${Date.now()}.jpg`, { type: 'image/jpeg' });
    const formData = new FormData();
    formData.append('file', file);
    formData.append(
      'title',
      `Pikakuva #${String(assets.filter((a) => a.isPersonal).length + 1).padStart(3, '0')}`,
    );
    formData.append('kind', 'photo');
    formData.append('isPersonal', 'true');
    if (activeGroupId) formData.append('personalGroupId', activeGroupId);
    formData.append('photographer', currentName);
    handleUploadSubmit(formData);
  };

  const handleFilesFromCaptureBar = (files: File[]) => {
    files.forEach((file, idx) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '));
      formData.append('kind', 'photo');
      formData.append('isPersonal', 'true');
      if (activeGroupId) formData.append('personalGroupId', activeGroupId);
      formData.append('photographer', currentName);
      setTimeout(() => {
        handleUploadSubmit(formData);
      }, idx * 100);
    });
  };

  const handleRestoreAsset = async (asset: Asset) => {
    try {
      const restored = await restorePersonalAsset(asset.id);
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? restored : a)));
    } catch {
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? { ...a, status: 'published' } : a)));
    }
    showToast(`Kuva "${asset.title}" palautettu!`);
  };

  const handleUpdateGroupRetention = async (groupId: string, retentionHours: number | null) => {
    try {
      const updated = await updatePersonalGroup(groupId, { retentionHours });
      setPersonalGroups((prev) => prev.map((g) => (g.id === groupId ? updated : g)));
    } catch {
      setPersonalGroups((prev) =>
        prev.map((g) => (g.id === groupId ? { ...g, retentionHours } : g)),
      );
    }
    showToast(
      retentionHours === null
        ? 'Kansio asetettu säilymään toistaiseksi'
        : `Kansion säilytysaika päivitetty: ${retentionHours} h`,
    );
  };

  const counts = {
    omat: assets.filter((a) => a.isPersonal && a.status !== 'pending_deletion').length,
    kirjasto: assets.filter((a) => !a.isPersonal).length,
  };

  return (
    <div className="app-shell">
      {/* Top Navbar with 4 primary tabs: Omat | Kirjasto | Ilme | Hallinta */}
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenUpload={() => setIsUploadOpen(true)}
        user={currentUser}
        counts={counts}
      />

      {/* Main Content Area */}
      <main className="main-content">
        {activeTab === 'omat' && (
          <OmatView
            privateCollections={collections.filter((c) => c.isPrivate)}
            onCreatePrivateCollection={async () => {
              const name = prompt('Anna yksityisen kokoelman nimi:');
              if (!name || !name.trim()) return;
              try {
                const created = await createValopankkiCollection({
                  name: name.trim(),
                  isPrivate: true,
                });
                setCollections((prev) => [...prev, { ...created, assetIds: [] }]);
                showToast(`Yksityinen kokoelma luotu: "${created.name}"`);
              } catch (err: unknown) {
                showToast(
                  `Kokoelman luonti epäonnistui: ${err instanceof Error ? err.message : String(err)}`,
                );
              }
            }}
            groups={personalGroups}
            activeGroupId={activeGroupId}
            onSelectGroup={setActiveGroupId}
            assets={assets}
            viewMode={omatViewMode}
            onToggleViewMode={setOmatViewMode}
            showDeleted={showDeletedPersonal}
            onToggleShowDeleted={setShowDeletedPersonal}
            onUpdateGroupRetention={handleUpdateGroupRetention}
            onRestoreAsset={handleRestoreAsset}
            onSelectAsset={setSelectedAsset}
            onPublishToLibrary={handlePublishToLibrary}
            onDeleteAsset={handleDeleteAsset}
            onCreateGroup={async () => {
              const name = prompt('Anna uuden kansion nimi:');
              if (name && name.trim()) {
                const retentionInput = prompt(
                  'Säilytysaika tunteina (esim. 48). Jätä tyhjäksi, jos kuva säilyy toistaiseksi:',
                );
                const retentionHours =
                  retentionInput === null || retentionInput.trim() === ''
                    ? null
                    : Number.isFinite(Number(retentionInput)) && Number(retentionInput) > 0
                      ? Math.min(8760, Math.floor(Number(retentionInput)))
                      : 72;
                try {
                  const newGrp = await createPersonalGroup(name.trim(), undefined, retentionHours);
                  setPersonalGroups((prev) => [...prev, newGrp]);
                  setActiveGroupId(newGrp.id);
                  showToast(`Kansio "${newGrp.name}" luotu!`);
                } catch {
                  const fallbackGrp: PersonalGroup = {
                    id: `grp-${Date.now()}`,
                    name: name.trim(),
                    retentionHours: 72,
                    itemCount: 0,
                    createdAt: new Date().toISOString(),
                  };
                  setPersonalGroups((prev) => [...prev, fallbackGrp]);
                  setActiveGroupId(fallbackGrp.id);
                  showToast(`Kansio "${fallbackGrp.name}" luotu!`);
                }
              }
            }}
            onOpenUpload={() => setIsUploadOpen(true)}
          />
        )}

        {activeTab === 'kirjasto' && (
          <MediaLibraryView
            assets={assets}
            collections={collections.filter((c) => !c.isPrivate)}
            currentUser={currentUser}
            onSelectAsset={setSelectedAsset}
            onOpenUpload={() => setIsUploadOpen(true)}
            viewMode={libraryViewMode}
            onToggleViewMode={setLibraryViewMode}
            onExportValoBundle={async (exportAssets, title) => {
              try {
                showToast(`Luodaan .valo-pakettia: "${title}"...`);
                const blob = await exportValoBundle(exportAssets, title);
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.valo`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                showToast(`Paketti "${a.download}" ladattu!`);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : String(err);
                showToast(`Vienti epäonnistui: ${msg}`);
              }
            }}
            onCreateCollection={async ({ name }) => {
              const created = await createValopankkiCollection({ name, isPrivate: false });
              setCollections((prev) => [...prev, { ...created, assetIds: [] }]);
              showToast(`Kokoelma luotu: "${created.name}"`);
            }}
            onEditCollectionName={(collectionId, newName) => {
              setCollections((prev) =>
                prev.map((c) => (c.id === collectionId ? { ...c, name: newName } : c)),
              );
              showToast(`Kokoelman nimi päivitetty: "${newName}"`);
            }}
          />
        )}

        {activeTab === 'ilme' && (
          <IlmeView
            assets={assets}
            onSelectAsset={setSelectedAsset}
            onCopyColor={handleCopyColor}
            copiedHex={copiedHex}
          />
        )}

        {activeTab === 'hallinta' && (
          <HallintaView
            user={currentUser}
            onTenantChanged={() => {
              loadData();
            }}
            showToast={showToast}
          />
        )}
      </main>

      {/* Persistent Mobile & Desktop Floating CaptureBar (ImageHost-style) */}
      <CaptureBar
        groups={personalGroups}
        assets={assets}
        activeGroupId={activeGroupId}
        onSelectGroup={setActiveGroupId}
        onFilesSelected={handleFilesFromCaptureBar}
        onOpenLiveCamera={() => setIsLiveCameraOpen(true)}
      />

      {/* Asset Detail Modal */}
      {selectedAsset && (
        <AssetDetailModal
          asset={selectedAsset}
          onClose={() => setSelectedAsset(null)}
          onDeleteAsset={handleDeleteAsset}
          onCopyText={handleCopyText}
          onCanvaUse={handleCanvaUse}
        />
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
        <UploadModal
          onClose={() => setIsUploadOpen(false)}
          onUploadSuccess={() => {}}
          onUploadSubmit={handleUploadSubmit}
          onValoBundleImported={(importedAssets, bundleName) => {
            setAssets((prev) => [...importedAssets, ...prev]);
            showToast(
              `Paketti "${bundleName}" tuotu onnistuneesti (${importedAssets.length} aineistoa)!`,
            );
          }}
        />
      )}

      {/* Live WebRTC Camera Modal */}
      {isLiveCameraOpen && (
        <CameraModal onClose={() => setIsLiveCameraOpen(false)} onCapture={handleCameraCapture} />
      )}

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className="toast">
            <Check size={16} style={{ color: 'var(--color-gold)' }} />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
}
