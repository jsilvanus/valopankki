import React from 'react';
import type { Asset, BrandKit } from '../types.js';
import { fetchOriginalDownloadUrl } from '../api.js';
import { Copy, Download, Palette, Type, Shield, Check } from 'lucide-react';

interface BrandKitViewProps {
  brandKit: BrandKit;
  assets: Asset[];
  onSelectAsset: (asset: Asset) => void;
  onCopyColor: (hex: string) => void;
  copiedHex: string | null;
}

const COLOR_NAMES: Record<string, string> = {
  '#0D2C54': 'Pääväri Laivastonsininen',
  '#F4B41A': 'Kirkkokulta (Aksentti)',
  '#F8F9FA': 'Puhdas Taustavalkoinen',
  '#2B4C7E': 'Syvä Liuskeensininen',
  '#EAE6DF': 'Lämmin Hiekkakivi',
  '#121826': 'Tumma Hiilenharmaa',
};

export const BrandKitView: React.FC<BrandKitViewProps> = ({
  brandKit,
  assets,
  onSelectAsset,
  onCopyColor,
  copiedHex,
}) => {
  const brandAssets = assets.filter((a) => a.isBrandAsset);

  const handleDownload = async (e: React.MouseEvent, asset: Asset) => {
    e.stopPropagation();
    // Only the original is downloaded; the 320 px thumbnail is never saved as the file.
    const url = await fetchOriginalDownloadUrl(asset).catch(() => undefined);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = asset.fileName || `${asset.title}.${asset.format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="brandkit-layout">
      {/* Intro section */}
      <div className="section-header">
        <h2>Seurakunnan virallinen brändikitti</h2>
        <p>
          Keskitetty visuaalinen ohjeisto, viralliset värit, typografia ja ladattavat logot
          seurakunnan työntekijöille, viestinnälle ja yhteistyökumppaneille.
        </p>
      </div>

      {/* 1. Color Palette Cards */}
      <section className="brand-section-card">
        <h3>
          <Palette size={20} style={{ color: 'var(--color-navy)' }} />
          Viralliset brändivärit
        </h3>
        <p className="section-description">
          Klikkaa mitä tahansa värikorttia kopioidaksesi HEX-värikoodin leikepöydälle Canvaa,
          julkaisuja tai verkkoa varten.
        </p>

        <div className="color-swatch-grid">
          {brandKit.primaryColors.map((hex) => {
            const isCopied = copiedHex === hex;
            const name = COLOR_NAMES[hex.toUpperCase()] || 'Brändisävy';

            return (
              <div
                key={hex}
                className="color-card"
                onClick={() => onCopyColor(hex)}
                title={`Kopioi värikoodi ${hex}`}
              >
                <div className="color-swatch-box" style={{ backgroundColor: hex }}>
                  <div className="color-copy-overlay">
                    {isCopied ? (
                      <>
                        <Check size={14} /> Kopioitu!
                      </>
                    ) : (
                      <>
                        <Copy size={14} /> Kopioi HEX
                      </>
                    )}
                  </div>
                </div>
                <div className="color-info">
                  <div className="color-name">{name}</div>
                  <div className="color-hex">{hex}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Typography Guide Section */}
      <section className="brand-section-card">
        <h3>
          <Type size={20} style={{ color: 'var(--color-navy)' }} />
          Typografia &amp; Kirjasinperheet
        </h3>
        <p className="section-description">
          Viestinnän yhtenäisen ilmeen takaamiseksi otsikoissa käytetään arvokasta
          Lora-serif-kirjasinta ja leipätekstissä helppolukuista Inter-sans-serif-kirjasinta.
        </p>

        <div className="typography-grid">
          {/* Lora card */}
          <div className="typography-card">
            <div className="type-meta">
              <span className="type-role">Otsikot &amp; Nostot</span>
              <span className="type-family-badge">Lora (Serif)</span>
            </div>
            <div className="type-preview-h">Valon ja toivon yhteisö</div>
            <div className="type-preview-sub">Jumalanpalvelukset ja juhlahetket arjessa</div>
            <p className="type-preview-body" style={{ fontFamily: 'var(--font-serif)' }}>
              Lora tuo seurakunnan viesteihin lämpöä, arvokkuutta ja vuosisataista perintöä.
              Soveltuu kirkkolehtiin, otsikoihin ja julisteisiin.
            </p>
          </div>

          {/* Inter card */}
          <div className="typography-card">
            <div className="type-meta">
              <span className="type-role">Leipäteksti &amp; Digikanavat</span>
              <span className="type-family-badge">Inter (Sans-serif)</span>
            </div>
            <div
              className="type-preview-h"
              style={{ fontFamily: 'var(--font-sans)', fontSize: '1.45rem' }}
            >
              Selkeä, moderni ja saavutettava
            </div>
            <p className="type-preview-body">
              Inter varmistaa korkean luettavuuden niin mobiililaitteilla, Canva-somepohjissa kuin
              tulosteiden pienissä teksteissä.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Official Brand Assets Grid */}
      <section className="brand-section-card">
        <h3>
          <Shield size={20} style={{ color: 'var(--color-navy)' }} />
          Viralliset logot ja symbolit ({brandAssets.length} kpl)
        </h3>
        <p className="section-description">
          Riihimäen seurakunnan hyväksytyt päälogot, kirkkovuoden symbolit ja liturgiset tunnukset.
          Klikkaa auki nähdäksesi kaikki mittasuhteet ja Canva-linkit tai lataa master-tiedosto
          suoraan.
        </p>

        <div className="brand-assets-grid">
          {brandAssets.map((asset) => (
            <div key={asset.id} className="brand-asset-card" onClick={() => onSelectAsset(asset)}>
              <div className="brand-thumb-wrap" title="Avaa tarkemmat tiedot">
                <img src={asset.previewUrl} alt={asset.title} className="brand-thumb-img" />
              </div>
              <div className="brand-card-body">
                <h4 className="brand-card-title">{asset.title}</h4>
                <p className="brand-card-desc">{asset.description}</p>
                <div className="brand-card-footer">
                  <span
                    className="tag-pill"
                    style={{ textTransform: 'uppercase', fontWeight: 600 }}
                  >
                    {asset.format} • {asset.aspectRatio || '1:1'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={(e) => handleDownload(e, asset)}
                    title={`Lataa ${asset.fileName}`}
                  >
                    <Download size={14} />
                    <span>Lataa master</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
