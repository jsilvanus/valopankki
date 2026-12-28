import React, { useState, useRef } from 'react';
import {
  X,
  UploadCloud,
  FileCheck,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  PackageCheck,
} from 'lucide-react';
import type { Asset, AssetKind } from '../types.js';
import { parseValoBundle } from '../utils/valoBundle.js';

interface UploadModalProps {
  onClose: () => void;
  onUploadSuccess: (newAsset: Asset) => void;
  onUploadSubmit: (formData: FormData) => Promise<Asset>;
  onValoBundleImported?: (assets: Asset[], bundleName: string) => void;
}

export const UploadModal: React.FC<UploadModalProps> = ({
  onClose,
  onUploadSuccess,
  onUploadSubmit,
  onValoBundleImported,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [, setIsValoBundle] = useState(false);
  const [importedBundleCount, setImportedBundleCount] = useState<number | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<AssetKind>('graphic');
  const [isBrandAsset, setIsBrandAsset] = useState(false);
  const [namesPerson, setNamesPerson] = useState(false);
  const [isPersonal, setIsPersonal] = useState(false);
  const [photographer, setPhotographer] = useState('');
  const [tags, setTags] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successAsset, setSuccessAsset] = useState<Asset | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (file: File) => {
    const name = file.name.toLowerCase();

    // Check for .valo bundle package
    if (name.endsWith('.valo') || name.endsWith('.zip')) {
      try {
        setIsUploading(true);
        setErrorMessage(null);
        const assets = await parseValoBundle(file);
        setIsUploading(false);
        setIsValoBundle(true);
        setImportedBundleCount(assets.length);
        if (onValoBundleImported) {
          onValoBundleImported(assets, file.name);
        }
        return;
      } catch (err: unknown) {
        setIsUploading(false);
        setErrorMessage(err instanceof Error ? err.message : 'Virhe .valo-paketin avaamisessa.');
        return;
      }
    }

    // Normal individual image
    const allowed = ['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp'];
    const hasValidExt =
      name.endsWith('.svg') ||
      name.endsWith('.png') ||
      name.endsWith('.jpg') ||
      name.endsWith('.jpeg') ||
      name.endsWith('.webp');

    if (!allowed.includes(file.type) && !hasValidExt) {
      setErrorMessage('Tuetut tiedostot: .valo (paketti), SVG, PNG, JPEG ja WebP.');
      return;
    }

    setErrorMessage(null);
    setSelectedFile(file);
    if (!title) {
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setTitle(cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1));
    }

    if (name.endsWith('.svg')) {
      setKind('logo');
      setIsBrandAsset(true);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMessage('Valitse ensin tiedosto.');
      return;
    }
    if (!title.trim()) {
      setErrorMessage('Anna tiedostolle kuvaava otsikko.');
      return;
    }

    setIsUploading(true);
    setUploadProgress(20);
    setErrorMessage(null);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('title', title.trim());
    formData.append('kind', kind);
    formData.append('isBrandAsset', String(isBrandAsset));
    formData.append('namesPerson', String(namesPerson));
    formData.append('isPersonal', String(isPersonal));
    if (photographer.trim()) {
      formData.append('photographer', photographer.trim());
    }
    formData.append('tags', tags);

    // Simulated progress; stopped on success and on failure alike.
    const progressTimer = setInterval(() => {
      setUploadProgress((p) => (p < 90 ? p + 25 : p));
    }, 150);
    try {
      const created = await onUploadSubmit(formData);
      setUploadProgress(100);
      setSuccessAsset(created);
      onUploadSuccess(created);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Lataus epäonnistui. Tarkista verkkoyhteys ja oikeudet.';
      setErrorMessage(msg);
      setIsUploading(false);
    } finally {
      clearInterval(progressTimer);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-container"
        style={{ maxWidth: '620px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3>Lataa uusi media Valopankkiin</h3>
          <button type="button" className="modal-close-btn" onClick={onClose} title="Sulje">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {importedBundleCount !== null ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
              <PackageCheck
                size={56}
                style={{ color: 'var(--color-gold)', margin: '0 auto 1rem' }}
              />
              <h3
                style={{
                  fontFamily: 'var(--font-serif)',
                  color: 'var(--color-navy)',
                  marginBottom: '0.5rem',
                }}
              >
                .valo-paketti tuotu onnistuneesti!
              </h3>
              <p
                style={{
                  color: 'var(--color-text-secondary)',
                  fontSize: '0.95rem',
                  marginBottom: '1.5rem',
                }}
              >
                Paketista tuotiin <strong>{importedBundleCount}</strong> aineistoa ja niiden
                metatiedot Valopankkiin. Logot ja symbolit ovat heti käytettävissä.
              </p>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Sulje ja tarkastele tuotuja logoja
              </button>
            </div>
          ) : successAsset ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
              <CheckCircle2
                size={56}
                style={{ color: 'var(--color-success)', margin: '0 auto 1rem' }}
              />
              <h3
                style={{
                  fontFamily: 'var(--font-serif)',
                  color: 'var(--color-navy)',
                  marginBottom: '0.5rem',
                }}
              >
                Media ladattu onnistuneesti!
              </h3>
              <p
                style={{
                  color: 'var(--color-text-secondary)',
                  fontSize: '0.9rem',
                  marginBottom: '1.5rem',
                }}
              >
                Tiedosto &quot;{successAsset.title}&quot; on nyt käytettävissä mediakirjastossa ja
                valmiina synkronoitu Canvaan.
              </p>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Sulje ja tarkastele kirjastoa
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              {/* Dropzone */}
              <div
                className={`dropzone ${isDragOver ? 'dragover' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  accept=".valo,.zip,.svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handleFileSelect(file);
                    }
                  }}
                />
                <UploadCloud className="dropzone-icon" />
                <div className="dropzone-title">
                  {selectedFile
                    ? 'Vaihda valittu tiedosto'
                    : 'Pudota .valo-paketti tai kuvatiedosto tähän'}
                </div>
                <div className="dropzone-hint">
                  Tuetut formaatit: <strong>.valo</strong> (paketti manifestilla), SVG, PNG, JPEG ja
                  WebP. Enimmäiskoko 50 MB.
                </div>

                {selectedFile && (
                  <div className="selected-file-badge">
                    <FileCheck size={16} />
                    <span>
                      {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
                    </span>
                  </div>
                )}
              </div>

              {/* Error alert */}
              {errorMessage && (
                <div
                  style={{
                    backgroundColor: 'var(--color-danger-bg)',
                    color: '#dc2626',
                    padding: '0.65rem 0.9rem',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.85rem',
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <AlertCircle size={16} />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Form Inputs */}
              <div className="form-group">
                <label className="form-label" htmlFor="asset-title">
                  Otsikko *
                </label>
                <input
                  id="asset-title"
                  type="text"
                  required
                  placeholder="Esim. Riihimäen seurakunta — Nuorisotyön kesälogo"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="asset-kind">
                    Tyyppi
                  </label>
                  <select
                    id="asset-kind"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as AssetKind)}
                    className="form-select"
                  >
                    <option value="logo">Logo (Virallinen tunnus)</option>
                    <option value="symbol">Symboli (Liturginen / kirkkovuosi)</option>
                    <option value="graphic">Grafiikka (Kuvitus tai tausta)</option>
                    <option value="photo">Valokuva (Tapahtuma / arkkitehtuuri)</option>
                    <option value="badge">Badge / Leima</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="asset-tags">
                    Tagit (pilkulla erotettuna)
                  </label>
                  <input
                    id="asset-tags"
                    type="text"
                    placeholder="Esim. joulu, kuoro, nuoret, 2026"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="asset-photographer">
                  Valokuvaaja / Tekijä (säilyy aina metatiedoissa)
                </label>
                <input
                  id="asset-photographer"
                  type="text"
                  placeholder="Esim. Matti Meikäläinen / Riihimäen srk"
                  value={photographer}
                  onChange={(e) => setPhotographer(e.target.value)}
                  className="form-input"
                />
              </div>

              <div className="form-group" style={{ marginTop: '0.25rem' }}>
                <label className="form-checkbox-row">
                  <input
                    type="checkbox"
                    checked={isPersonal}
                    onChange={(e) => setIsPersonal(e.target.checked)}
                  />
                  <span>
                    Tallenna henkilökohtaiseen <strong>Omat kuvat</strong> -osioon (ei siirry
                    suoraan jaettuun Mediakirjastoon)
                  </span>
                </label>
              </div>

              <div className="form-group" style={{ marginTop: '0.25rem' }}>
                <label className="form-checkbox-row">
                  <input
                    type="checkbox"
                    checked={isBrandAsset}
                    onChange={(e) => setIsBrandAsset(e.target.checked)}
                  />
                  <span>
                    <Sparkles
                      size={14}
                      style={{ display: 'inline', color: 'var(--color-gold)', marginRight: '4px' }}
                    />
                    Merkitse viralliseksi bränditiedostoksi (näytetään Ilme-näkymässä)
                  </span>
                </label>
              </div>

              <div className="form-group" style={{ marginTop: '0.25rem' }}>
                <label className="form-checkbox-row">
                  <input
                    type="checkbox"
                    checked={namesPerson}
                    onChange={(e) => setNamesPerson(e.target.checked)}
                  />
                  <span>Kuvassa on ihminen: tekoäly ei näe nimikenttiä, kuvausta eikä tageja</span>
                </label>
              </div>

              {/* Progress bar */}
              {isUploading && (
                <div style={{ margin: '1rem 0' }}>
                  <div
                    style={{
                      height: '6px',
                      backgroundColor: '#e2e8f0',
                      borderRadius: 'var(--radius-full)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${uploadProgress}%`,
                        height: '100%',
                        backgroundColor: 'var(--color-gold)',
                        transition: 'width 0.2s ease',
                      }}
                    />
                  </div>
                  <div
                    style={{
                      fontSize: '0.75rem',
                      color: 'var(--color-text-muted)',
                      marginTop: '0.35rem',
                      textAlign: 'right',
                    }}
                  >
                    Käsitellään ja luodaan variantit... {uploadProgress}%
                  </div>
                </div>
              )}

              {/* Submit & Cancel */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '0.75rem',
                  marginTop: '1.5rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid var(--color-border)',
                }}
              >
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={onClose}
                  disabled={isUploading}
                >
                  Peruuta
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isUploading || !selectedFile}
                >
                  <UploadCloud size={16} />
                  <span>{isUploading ? 'Ladataan...' : 'Tallenna Valopankkiin'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
