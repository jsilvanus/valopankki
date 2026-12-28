import React, { useEffect, useState } from 'react';
import type { Asset } from '../types.js';
import { fetchAssetDetail, setAssetNamesPerson } from '../api.js';
import { X, Download, Copy, Trash2, Check, Sparkles, Palette, Info } from 'lucide-react';

interface AssetDetailModalProps {
  asset: Asset;
  onClose: () => void;
  onDeleteAsset: (id: string) => Promise<void>;
  onCopyText: (text: string, label: string) => void;
  onCanvaUse: (asset: Asset) => void;
  /** Editors and admins may mark or clear "shows a person". */
  canEdit?: boolean;
}

export function getAssetVariantUrl(asset: Asset, variantType: string): string | undefined {
  return (
    asset.variantUrls?.find((variant) => variant.type === variantType)?.url ??
    asset.variants?.find((variant) => variant.variantType === variantType)?.url
  );
}

export const AssetDetailModal: React.FC<AssetDetailModalProps> = ({
  asset,
  onClose,
  onDeleteAsset,
  onCopyText,
  onCanvaUse,
  canEdit = false,
}) => {
  const [namesPerson, setNamesPerson] = useState(Boolean(asset.namesPerson));
  const [namesPersonError, setNamesPersonError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copiedCanva, setCopiedCanva] = useState(false);

  const handleCopyCanva = () => {
    onCopyText(asset.id, 'Asset ID');
    onCanvaUse(asset);
    setCopiedCanva(true);
    setTimeout(() => setCopiedCanva(false), 2500);
  };

  // Lists leave out the download addresses; the detail has the master and every size.
  const [detailed, setDetailed] = useState<Asset | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetchAssetDetail(asset.id).then((detail) => {
      if (alive && detail) setDetailed(detail);
    });
    return () => {
      alive = false;
    };
  }, [asset.id]);
  const source = detailed ?? asset;

  const handleDownloadVariant = (name: string, format: Asset['format'] | 'webp', url?: string) => {
    // Never saves the 320 px thumbnail under another name: no address means no download.
    if (!url) {
      setDownloadNote('Tiedostoa ei saatu ladattua. Yritä uudelleen hetken kuluttua.');
      return;
    }
    setDownloadNote(null);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${asset.title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-${name}.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setIsDeleting(true);
    await onDeleteAsset(asset.id);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <div>
            <h3>{asset.title}</h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              {asset.fileName} • {asset.format.toUpperCase()}
            </span>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} title="Sulje ikkuna">
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body">
          <div className="asset-detail-grid">
            {/* Left preview box */}
            <div>
              <div className="asset-preview-large-box">
                <img src={asset.previewUrl} alt={asset.title} className="asset-preview-large-img" />
              </div>

              {/* Description */}
              {asset.description && (
                <p
                  style={{
                    marginTop: '1rem',
                    fontSize: '0.9rem',
                    color: 'var(--color-text-secondary)',
                    lineHeight: 1.5,
                  }}
                >
                  {asset.description}
                </p>
              )}

              {/* Tags */}
              <div
                style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}
              >
                {asset.tags.map((t) => (
                  <span key={t} className="tag-pill">
                    #{t}
                  </span>
                ))}
              </div>
            </div>

            {/* Right metadata sidebar */}
            <div className="asset-meta-sidebar">
              {/* Canva Integration Box */}
              <div className="canva-integration-box">
                <h4>
                  <Sparkles size={16} /> Käytä Canvassa
                </h4>
                <p style={{ fontSize: '0.75rem', color: '#581c87', marginBottom: '0.5rem' }}>
                  Kopioi tunniste tai synkronoi suoraan Riihimäen seurakunnan Canva-työtilaan:
                </p>
                <div className="canva-code-row">
                  <input
                    type="text"
                    readOnly
                    value={asset.id}
                    className="canva-code-input"
                    title="Asset ID"
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleCopyCanva}
                    title="Kopioi tunniste ja kirjaa käyttö"
                  >
                    {copiedCanva ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedCanva ? 'Kopioitu!' : 'Kopioi'}</span>
                  </button>
                </div>
              </div>

              {/* Dominant Colors Palette Swatch */}
              {asset.dominantColors && asset.dominantColors.length > 0 && (
                <div className="meta-group">
                  <h4>
                    <Palette size={14} style={{ display: 'inline', marginRight: '4px' }} />
                    Hallitsevat värit (Swatches)
                  </h4>
                  <div className="detail-color-swatches">
                    {asset.dominantColors.map((hex) => (
                      <div
                        key={hex}
                        className="detail-color-chip"
                        onClick={() => onCopyText(hex, 'Värikoodi')}
                        title={`Kopioi ${hex}`}
                      >
                        <span className="detail-color-dot" style={{ backgroundColor: hex }} />
                        <span>{hex}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Technical Specifications */}
              <div className="meta-group">
                <h4>
                  <Info size={14} style={{ display: 'inline', marginRight: '4px' }} />
                  Tekniset tiedot
                </h4>
                <div className="meta-kv-list">
                  <div className="meta-kv-row">
                    <span className="meta-kv-label">Resoluutio</span>
                    <span className="meta-kv-value">
                      {asset.width && asset.height
                        ? `${asset.width} × ${asset.height} px`
                        : 'Skaalautuva vektori'}
                    </span>
                  </div>
                  <div className="meta-kv-row">
                    <span className="meta-kv-label">Kuvasuhde</span>
                    <span className="meta-kv-value">{asset.aspectRatio || '1:1'}</span>
                  </div>
                  <div className="meta-kv-row">
                    <span className="meta-kv-label">Tiedostokoko</span>
                    <span className="meta-kv-value">
                      {Math.round(Number(asset.fileSizeBytes || 0) / 1024)} KB
                    </span>
                  </div>
                  <div className="meta-kv-row">
                    <span className="meta-kv-label">MIME-tyyppi</span>
                    <span className="meta-kv-value">{asset.mimeType}</span>
                  </div>
                  <div className="meta-kv-row">
                    <span className="meta-kv-label">Bränditiedosto</span>
                    <span className="meta-kv-value">
                      {asset.isBrandAsset ? 'Kyllä (Virallinen)' : 'Ei'}
                    </span>
                  </div>
                  <div className="meta-kv-row">
                    <span className="meta-kv-label">Kuvassa on ihminen</span>
                    <span className="meta-kv-value">
                      {canEdit ? (
                        <label className="form-checkbox-row">
                          <input
                            type="checkbox"
                            checked={namesPerson}
                            onChange={(e) => {
                              const value = e.target.checked;
                              setNamesPerson(value);
                              setNamesPersonError(null);
                              setAssetNamesPerson(asset.id, value).catch(() => {
                                setNamesPerson(!value);
                                setNamesPersonError('Merkintää ei voitu tallentaa.');
                              });
                            }}
                          />
                          <span>
                            {namesPerson
                              ? 'Kyllä: tekoäly ei näe nimeä, kuvausta eikä tageja'
                              : 'Ei'}
                          </span>
                        </label>
                      ) : namesPerson ? (
                        'Kyllä'
                      ) : (
                        'Ei'
                      )}
                      {namesPersonError && (
                        <span
                          role="alert"
                          style={{ display: 'block', color: 'var(--color-danger, #b00020)' }}
                        >
                          {namesPersonError}
                        </span>
                      )}
                    </span>
                  </div>
                  {asset.photographer && (
                    <div className="meta-kv-row">
                      <span className="meta-kv-label">Valokuvaaja</span>
                      <span
                        className="meta-kv-value"
                        style={{ fontWeight: 600, color: 'var(--color-navy)' }}
                      >
                        📷 {asset.photographer}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Variant download buttons */}
              <div className="meta-group">
                <h4>
                  <Download size={14} style={{ display: 'inline', marginRight: '4px' }} />
                  Lataa formaatit ja koot
                </h4>
                {downloadNote && (
                  <p role="alert" className="variant-download-note">
                    {downloadNote}
                  </p>
                )}
                <div className="variant-buttons-list">
                  <button
                    type="button"
                    className="variant-btn"
                    onClick={() =>
                      handleDownloadVariant('master', asset.format, source.originalDownloadUrl)
                    }
                  >
                    <span>Alkuperäinen Master ({asset.format.toUpperCase()})</span>
                    <span className="variant-btn-meta">Täysi laatu</span>
                  </button>

                  <button
                    type="button"
                    className="variant-btn"
                    onClick={() =>
                      handleDownloadVariant(
                        'preview-1080p',
                        'webp',
                        getAssetVariantUrl(source, 'preview_1080p'),
                      )
                    }
                  >
                    <span>Web Preview 1080p (WebP)</span>
                    <span className="variant-btn-meta">1080px</span>
                  </button>

                  <button
                    type="button"
                    className="variant-btn"
                    onClick={() =>
                      handleDownloadVariant(
                        'thumb-320',
                        'webp',
                        getAssetVariantUrl(source, 'thumb_320'),
                      )
                    }
                  >
                    <span>Thumbnail 320px</span>
                    <span className="variant-btn-meta">Pienoiskuva</span>
                  </button>

                  <button
                    type="button"
                    className="variant-btn"
                    onClick={() =>
                      handleDownloadVariant(
                        '16-9',
                        'webp',
                        getAssetVariantUrl(source, 'landscape_16_9'),
                      )
                    }
                  >
                    <span>16:9 Vaakakuva</span>
                    <span className="variant-btn-meta">Videot &amp; Bannerit</span>
                  </button>

                  <button
                    type="button"
                    className="variant-btn"
                    onClick={() =>
                      handleDownloadVariant(
                        '9-16-stories',
                        'webp',
                        getAssetVariantUrl(source, 'portrait_9_16'),
                      )
                    }
                  >
                    <span>9:16 Pystykuva (Stories)</span>
                    <span className="variant-btn-meta">Instagram / TikTok</span>
                  </button>

                  <button
                    type="button"
                    className="variant-btn"
                    onClick={() =>
                      handleDownloadVariant(
                        '1-1-square',
                        'webp',
                        getAssetVariantUrl(source, 'square_1_1'),
                      )
                    }
                  >
                    <span>1:1 Neliökuva</span>
                    <span className="variant-btn-meta">Somejulkaisut</span>
                  </button>
                </div>
              </div>

              {/* Delete button */}
              <div
                style={{
                  marginTop: 'auto',
                  paddingTop: '1rem',
                  borderTop: '1px solid var(--color-border)',
                }}
              >
                {confirmDelete ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.8rem', color: '#dc2626', fontWeight: 600 }}>
                      Haluatko varmasti poistaa tiedoston?
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={handleDelete}
                        disabled={isDeleting}
                        style={{ flex: 1 }}
                      >
                        {isDeleting ? 'Poistetaan...' : 'Kyllä, poista'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setConfirmDelete(false)}
                      >
                        Peruuta
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={() => setConfirmDelete(true)}
                    style={{ width: '100%' }}
                  >
                    <Trash2 size={14} />
                    <span>Poista tiedosto</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
