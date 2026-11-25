import React, { useState, useEffect, useCallback } from 'react';
import type { Asset, BrandKit, UsageLog, ActiveTab } from './types.js';
import {
  fetchBrandKit,
  fetchAssets,
  fetchUsageLogs,
  uploadAsset,
  deleteAsset,
  logCanvaUsage,
} from './api.js';
import { SAMPLE_BRAND_KIT, SAMPLE_ASSETS, SAMPLE_USAGE_LOGS } from './sampleData.js';
import { Header } from './components/Header.js';
import { BrandKitView } from './components/BrandKitView.js';
import { MediaLibraryView } from './components/MediaLibraryView.js';
import { UsageLogView } from './components/UsageLogView.js';
import { AssetDetailModal } from './components/AssetDetailModal.js';
import { UploadModal } from './components/UploadModal.js';
import { TenantManagementView } from './components/TenantManagementView.js';
import { Palette, Image as ImageIcon, History, Check, Building2 } from 'lucide-react';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('brand-kit');
  const [brandKit, setBrandKit] = useState<BrandKit>(SAMPLE_BRAND_KIT);
  const [assets, setAssets] = useState<Asset[]>(SAMPLE_ASSETS);
  const [usageLogs, setUsageLogs] = useState<UsageLog[]>(SAMPLE_USAGE_LOGS);

  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  // Load data on mount
  const loadData = useCallback(async () => {
    try {
      const [bkData, assetsData, logsData] = await Promise.all([
        fetchBrandKit(),
        fetchAssets({}),
        fetchUsageLogs(),
      ]);
      setBrandKit(bkData);
      setAssets(assetsData.items);
      setUsageLogs(logsData);
    } catch (err) {
      console.warn('Using sample/local fallback data:', err);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Toast feedback helper
  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    showToast(`${label} kopioitu leikepöydälle: ${text}`);
  };

  const handleCopyColor = (hex: string) => {
    navigator.clipboard?.writeText(hex);
    setCopiedHex(hex);
    showToast(`Värikoodi ${hex} kopioitu leikepöydälle`);
    setTimeout(() => setCopiedHex(null), 2000);
  };

  const handleCanvaUse = (asset: Asset) => {
    logCanvaUsage(asset.id, asset.title, asset.format);
    // Refresh usage logs
    fetchUsageLogs().then(setUsageLogs);
  };

  const handleUploadSubmit = async (formData: FormData): Promise<Asset> => {
    const newAsset = await uploadAsset(formData);
    setAssets((prev) => [newAsset, ...prev]);
    showToast(`Asetti "${newAsset.title}" ladattu onnistuneesti!`);
    return newAsset;
  };

  const handleDeleteAsset = async (id: string) => {
    await deleteAsset(id);
    setAssets((prev) => prev.filter((a) => a.id !== id));
    setSelectedAsset(null);
    showToast('Asetti poistettu onnistuneesti.');
  };

  return (
    <div className="app-shell">
      {/* Top Header */}
      <Header
        onOpenUpload={() => setIsUploadOpen(true)}
        onOpenAdmin={() => setActiveTab('admin')}
      />

      {/* Navigation Tab Bar */}
      <nav className="nav-tabs-bar" aria-label="Näkymävalitsin">
        <div className="nav-tabs-container">
          <button
            type="button"
            className={`nav-tab-button ${activeTab === 'brand-kit' ? 'active' : ''}`}
            onClick={() => setActiveTab('brand-kit')}
          >
            <Palette size={18} />
            <span>Brändikitti</span>
          </button>

          <button
            type="button"
            className={`nav-tab-button ${activeTab === 'library' ? 'active' : ''}`}
            onClick={() => setActiveTab('library')}
          >
            <ImageIcon size={18} />
            <span>Mediakirjasto</span>
            <span className="badge-count">{assets.length}</span>
          </button>

          <button
            type="button"
            className={`nav-tab-button ${activeTab === 'usage-logs' ? 'active' : ''}`}
            onClick={() => setActiveTab('usage-logs')}
          >
            <History size={18} />
            <span>Käyttöloki</span>
            <span className="badge-count">{usageLogs.length}</span>
          </button>

          <button
            type="button"
            className={`nav-tab-button ${activeTab === 'admin' ? 'active' : ''}`}
            onClick={() => setActiveTab('admin')}
          >
            <Building2 size={18} />
            <span>Ylläpito &amp; Ilmoitukset</span>
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="main-content">
        {activeTab === 'brand-kit' && (
          <BrandKitView
            brandKit={brandKit}
            assets={assets}
            onSelectAsset={setSelectedAsset}
            onCopyColor={handleCopyColor}
            copiedHex={copiedHex}
          />
        )}

        {activeTab === 'library' && (
          <MediaLibraryView
            assets={assets}
            onSelectAsset={setSelectedAsset}
            onOpenUpload={() => setIsUploadOpen(true)}
          />
        )}

        {activeTab === 'usage-logs' && <UsageLogView logs={usageLogs} />}

        {activeTab === 'admin' && (
          <TenantManagementView
            onTenantChanged={() => {
              loadData();
            }}
            showToast={showToast}
          />
        )}
      </main>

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
          onUploadSuccess={() => {
            // Asset is added in handleUploadSubmit
          }}
          onUploadSubmit={handleUploadSubmit}
        />
      )}

      {/* Toast Notification */}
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
