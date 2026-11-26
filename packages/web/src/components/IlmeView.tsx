import React, { useState } from 'react';
import type { Asset } from '../types.js';
import { Copy, Palette, Type, Shield, Check, Sparkles, Shapes } from 'lucide-react';

interface IlmeViewProps {
  assets: Asset[];
  onSelectAsset: (asset: Asset) => void;
  onCopyColor: (hex: string) => void;
  copiedHex: string | null;
}

interface ChurchColorGroup {
  name: string;
  leadHex: string;
  colors: {
    hex: string;
    rgb: string;
    cmyk: string;
    pms: string;
    role: string;
    contrast: string;
  }[];
}

const CHURCH_PALETTES: ChurchColorGroup[] = [
  {
    name: 'Sininen',
    leadHex: '#1D36C6',
    colors: [
      {
        hex: '#112077',
        rgb: '17, 32, 119',
        cmyk: '100, 91, 0, 2',
        pms: 'Blue 072 C',
        role: 'Tumma päänsävy',
        contrast: 'AAA',
      },
      {
        hex: '#1D36C6',
        rgb: '29, 54, 198',
        cmyk: '87, 70, 0, 0',
        pms: '2728 C',
        role: 'Paletin pääväri',
        contrast: 'AAA',
      },
      {
        hex: '#4DAAE6',
        rgb: '77, 170, 230',
        cmyk: '60, 11, 0, 0',
        pms: '2915 C',
        role: 'Keskisävy',
        contrast: 'AA',
      },
      {
        hex: '#E5F3FA',
        rgb: '229, 243, 250',
        cmyk: '21, 1, 0, 0',
        pms: '290 C',
        role: 'Vaalea taustasävy',
        contrast: 'AAA',
      },
    ],
  },
  {
    name: 'Keltainen',
    leadHex: '#FFDE00',
    colors: [
      {
        hex: '#000000',
        rgb: '0, 0, 0',
        cmyk: '60, 40, 40, 100',
        pms: 'Black C',
        role: 'Kontrastimusta',
        contrast: 'AAA',
      },
      {
        hex: '#FFDE00',
        rgb: '255, 222, 0',
        cmyk: '0, 1, 100, 0',
        pms: 'Yellow C',
        role: 'Paletin pääväri',
        contrast: 'AAA',
      },
      {
        hex: '#FFF299',
        rgb: '255, 242, 153',
        cmyk: '0, 0, 70, 0',
        pms: '101 C',
        role: 'Pastellisävy',
        contrast: 'AAA',
      },
      {
        hex: '#FFFADA',
        rgb: '255, 250, 218',
        cmyk: '0, 0, 20, 0',
        pms: '9121 C',
        role: 'Vaalea sävy',
        contrast: 'AAA',
      },
    ],
  },
  {
    name: 'Oranssi',
    leadHex: '#FF8429',
    colors: [
      {
        hex: '#C24700',
        rgb: '194, 71, 0',
        cmyk: '0, 72, 100, 10',
        pms: '1525 C',
        role: 'Syvä oranssi',
        contrast: 'AA',
      },
      {
        hex: '#FF8429',
        rgb: '255, 132, 41',
        cmyk: '0, 62, 90, 0',
        pms: '151 C',
        role: 'Paletin pääväri',
        contrast: 'AAA',
      },
      {
        hex: '#FFA766',
        rgb: '255, 167, 102',
        cmyk: '0, 50, 75, 0',
        pms: '150 C',
        role: 'Vaalea oranssi',
        contrast: 'AAA',
      },
      {
        hex: '#FFF9F2',
        rgb: '255, 249, 242',
        cmyk: '0, 20, 35, 0',
        pms: '9180 C',
        role: 'Pohjasävy',
        contrast: 'AAA',
      },
    ],
  },
  {
    name: 'Purppura',
    leadHex: '#942E75',
    colors: [
      {
        hex: '#601C4D',
        rgb: '96, 28, 77',
        cmyk: '45, 100, 0, 32',
        pms: '249 C',
        role: 'Syvä purppura',
        contrast: 'AAA',
      },
      {
        hex: '#942E75',
        rgb: '148, 46, 117',
        cmyk: '41, 100, 0, 3',
        pms: '2415 C',
        role: 'Paletin pääväri',
        contrast: 'AAA',
      },
      {
        hex: '#EEB6DD',
        rgb: '238, 182, 221',
        cmyk: '20, 50, 0, 0',
        pms: '0521 C',
        role: 'Pastellipurppura',
        contrast: 'AA',
      },
      {
        hex: '#FFECE4',
        rgb: '255, 236, 228',
        cmyk: '0, 6, 9, 4',
        pms: '9240 C',
        role: 'Vaaleanpunerva sävy',
        contrast: 'AAA',
      },
    ],
  },
  {
    name: 'Punainen',
    leadHex: '#EB0F3B',
    colors: [
      {
        hex: '#9A0A27',
        rgb: '154, 10, 39',
        cmyk: '0, 100, 65, 26',
        pms: '187 C',
        role: 'Tummanpunainen',
        contrast: 'AAA',
      },
      {
        hex: '#EB0F3B',
        rgb: '235, 15, 59',
        cmyk: '0, 95, 64, 0',
        pms: '185 C',
        role: 'Paletin pääväri',
        contrast: 'AA',
      },
      {
        hex: '#F9B2C0',
        rgb: '249, 178, 192',
        cmyk: '0, 40, 10, 0',
        pms: '0331 C',
        role: 'Vaaleanpunainen',
        contrast: 'AA',
      },
      {
        hex: '#FFEDF7',
        rgb: '255, 237, 247',
        cmyk: '0, 10, 8, 2',
        pms: '9280 C',
        role: 'Pohjasävy',
        contrast: 'AAA',
      },
    ],
  },
  {
    name: 'Vihreä',
    leadHex: '#028342',
    colors: [
      {
        hex: '#005E2C',
        rgb: '0, 94, 44',
        cmyk: '92, 0, 88, 50',
        pms: '349 C',
        role: 'Metsänvihreä',
        contrast: 'AAA',
      },
      {
        hex: '#028342',
        rgb: '2, 131, 66',
        cmyk: '92, 0, 84, 20',
        pms: '348 C',
        role: 'Paletin pääväri',
        contrast: 'AA',
      },
      {
        hex: '#B4DEC7',
        rgb: '180, 222, 199',
        cmyk: '45, 0, 42, 0',
        pms: '345 C',
        role: 'Vaalea vihreä',
        contrast: 'AA',
      },
      {
        hex: '#E9F5EE',
        rgb: '233, 245, 238',
        cmyk: '20, 0, 20, 0',
        pms: '9520 C',
        role: 'Pohjasävy',
        contrast: 'AAA',
      },
    ],
  },
  {
    name: 'Lime',
    leadHex: '#93B93B',
    colors: [
      {
        hex: '#004718',
        rgb: '0, 71, 24',
        cmyk: '85, 0, 90, 75',
        pms: '357 C',
        role: 'Tumma limevihreä',
        contrast: 'AAA',
      },
      {
        hex: '#3F841F',
        rgb: '63, 132, 31',
        cmyk: '75, 0, 92, 22',
        pms: '363 C',
        role: 'Kirkas oliivi',
        contrast: 'AA',
      },
      {
        hex: '#93B93B',
        rgb: '147, 185, 59',
        cmyk: '52, 0, 100, 28',
        pms: '377 C',
        role: 'Paletin pääväri',
        contrast: 'AAA',
      },
      {
        hex: '#F4F8EB',
        rgb: '244, 248, 235',
        cmyk: '8, 0, 15, 0',
        pms: '9580 C',
        role: 'Vaalea sävy',
        contrast: 'AAA',
      },
    ],
  },
  {
    name: 'Kulta',
    leadHex: '#7F6A3D',
    colors: [
      {
        hex: '#554728',
        rgb: '85, 71, 40',
        cmyk: '0, 22, 85, 86',
        pms: '449 C',
        role: 'Tumma kirkkokulta',
        contrast: 'AAA',
      },
      {
        hex: '#7F6A3D',
        rgb: '127, 106, 61',
        cmyk: '0, 12, 41, 48',
        pms: '871 C',
        role: 'Paletin pääväri (metallinen)',
        contrast: 'AA',
      },
      {
        hex: '#C6AA76',
        rgb: '198, 170, 118',
        cmyk: 'Valmistelussa',
        pms: 'Valmistelussa',
        role: 'Keskikulta',
        contrast: 'AAA',
      },
      {
        hex: '#F3EEE7',
        rgb: '243, 238, 231',
        cmyk: '0, 2, 12, 10',
        pms: '9183 C',
        role: 'Lämmin paperivalkoinen',
        contrast: 'AAA',
      },
    ],
  },
];

export const IlmeView: React.FC<IlmeViewProps> = ({
  assets,
  onSelectAsset,
  onCopyColor,
  copiedHex,
}) => {
  const [selectedPalette, setSelectedPalette] = useState<string>('Sininen');
  const activePalette =
    CHURCH_PALETTES.find((p) => p.name === selectedPalette) || CHURCH_PALETTES[0]!;

  const brandAssets = assets.filter((a) => a.isBrandAsset);
  const logos = brandAssets.filter((a) => a.kind === 'logo');
  const pictograms = brandAssets.filter((a) => a.kind === 'symbol');
  const backgrounds = brandAssets.filter((a) => a.kind === 'graphic');

  return (
    <div className="ilme-workspace">
      {/* Intro */}
      <div className="section-header">
        <h2>Kirkon &amp; Riihimäen seurakunnan visuaalinen ilme</h2>
        <p>
          "Kohti yhteistä ilmettä" -ohjeiston mukaiset 8 liturgista väripalettia, viralliset Martti-
          ja Aptos-fontit, vektoripiktogrammit ja taustakuviot. Riihimäen oma seurakuntalogo
          säilyttää oman itsenäisen identiteettinsä.
        </p>
      </div>

      {/* 1. Värit & Paletit */}
      <section className="brand-section-card">
        <div className="section-title-row">
          <h3>
            <Palette size={20} style={{ color: 'var(--color-navy)' }} />
            Viralliset väripaletit (8 liturgista väriä, WCAG AA / AAA)
          </h3>
          <div className="palette-pills">
            {CHURCH_PALETTES.map((p) => (
              <button
                key={p.name}
                type="button"
                className={`palette-selector-btn ${selectedPalette === p.name ? 'active' : ''}`}
                onClick={() => setSelectedPalette(p.name)}
              >
                <span className="dot" style={{ backgroundColor: p.leadHex }} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="palette-grid">
          {activePalette.colors.map((c) => {
            const isCopied = copiedHex === c.hex;
            return (
              <div
                key={c.hex}
                className="color-chip-card"
                onClick={() => onCopyColor(c.hex)}
                title={`Kopioi värikoodi ${c.hex}`}
              >
                <div className="color-swatch-box" style={{ backgroundColor: c.hex }}>
                  <span className="wcag-badge">{c.contrast}</span>
                  <div className="copy-overlay">
                    {isCopied ? <Check size={14} /> : <Copy size={14} />}
                    <span>{isCopied ? 'Kopioitu!' : 'Kopioi'}</span>
                  </div>
                </div>
                <div className="color-details">
                  <div className="hex-title">{c.hex}</div>
                  <div className="role-sub">{c.role}</div>
                  <div className="spec-codes">
                    <span>RGB {c.rgb}</span>
                    <span>PMS {c.pms}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Typografia (Martti & Aptos) */}
      <section className="brand-section-card">
        <h3>
          <Type size={20} style={{ color: 'var(--color-navy)' }} />
          Typografia: Martti ja Aptos
        </h3>
        <p className="section-description">
          Ohjeiston mukaisesti kirkon ilme yhdistää perinteikkään Martti-otsikkofontin ja modernin
          selkeän Aptos-leipätekstifontin.
        </p>

        <div className="typography-showcase">
          <div className="font-card martti-card">
            <div className="font-header">
              <h4 style={{ fontFamily: 'Martti, serif' }}>Martti</h4>
              <span className="font-badge">Otsikot &amp; Nostot (Tomi Haaparanta)</span>
            </div>
            <p className="font-sample-big" style={{ fontFamily: 'Martti, serif' }}>
              Saan sinulta lohdun ja ilon
            </p>
            <p className="font-sample-alphabet" style={{ fontFamily: 'Martti, serif' }}>
              Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Xx Yy Zz Åå Ää Öö
            </p>
            <div className="font-footer">
              <span>
                Kirkon oma fontti (2011). Täydet käyttöoikeudet kirkon viestinnässä. Tiedostot
                bundlattu sovellukseen.
              </span>
            </div>
          </div>

          <div className="font-card aptos-card">
            <div className="font-header">
              <h4>Aptos</h4>
              <span className="font-badge">Leipäteksti &amp; Some (Steve Matteson)</span>
            </div>
            <p className="font-sample-big" style={{ fontFamily: 'Aptos, sans-serif' }}>
              Usko, toivo ja lähimmäisenrakkaus
            </p>
            <p className="font-sample-alphabet" style={{ fontFamily: 'Aptos, sans-serif' }}>
              Kun huolet painavat mieltäni, saan sinulta lohdun ja ilon. Suuri luettavuus kaikissa
              kanavissa.
            </p>
            <div className="font-footer">
              <span>
                Aptos Regular, Semibold, Bold &amp; Display. Valmiina Office- ja Canva-pohjissa.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Logot ja seurakunnan oma logo */}
      <section className="brand-section-card">
        <h3>
          <Shield size={20} style={{ color: 'var(--color-navy)' }} />
          Logot ja tunnukset
        </h3>
        <p className="section-description">
          Kirkon yhteinen ympyrälogo (suomi, ruotsi, englanti, saame) ja Riihimäen seurakunnan oma
          itsenäinen vaakavaakunalogo.
        </p>
        <div className="assets-subgrid">
          {logos.length > 0 ? (
            logos.map((asset) => (
              <div key={asset.id} className="asset-mini-card" onClick={() => onSelectAsset(asset)}>
                <img src={asset.previewUrl} alt={asset.title} />
                <span>{asset.title}</span>
              </div>
            ))
          ) : (
            <p className="placeholder-text">
              Lataa seurakunnan ja kirkon vektorilogot Mediakirjastoon.
            </p>
          )}
        </div>
      </section>

      {/* 4. Piktogrammit (001-039) */}
      <section className="brand-section-card">
        <h3>
          <Sparkles size={20} style={{ color: 'var(--color-navy)' }} />
          Piktogrammit (SVG-vektorit &amp; Animoidut GIF)
        </h3>
        <p className="section-description">
          Viralliset symboliset kuvakkeet (001 sormukset, 002 kala, 003 raamattu, 005 kyyhky, 013
          kynttilä, 031 enkeli jne.). SVG-piktogrammien täyttöväri vaihtuu Canvassa vapaasti
          valitulla kirkon brändivärillä.
        </p>
        <div className="assets-subgrid">
          {pictograms.map((asset) => (
            <div key={asset.id} className="asset-mini-card" onClick={() => onSelectAsset(asset)}>
              <img src={asset.previewUrl} alt={asset.title} />
              <span>{asset.title}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Taustakuviot */}
      <section className="brand-section-card">
        <h3>
          <Shapes size={20} style={{ color: 'var(--color-navy)' }} />
          Taustakuviot (Vektorigrafiikat 001–021)
        </h3>
        <p className="section-description">
          Kirkkoarkkitehtuurista ja luonnosta ammentavat pelkistetyt siluetit parantamaan tekstin
          luettavuutta valokuvien päällä.
        </p>
        <div className="assets-subgrid">
          {backgrounds.map((asset) => (
            <div key={asset.id} className="asset-mini-card" onClick={() => onSelectAsset(asset)}>
              <img src={asset.previewUrl} alt={asset.title} />
              <span>{asset.title}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
