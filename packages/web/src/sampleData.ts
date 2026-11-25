import type { Asset, BrandKit, UsageLog } from './types.js';

// SVG generator helpers to produce crisp vector data URIs
function makeSvgDataUri(svgContent: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svgContent)}`;
}

export const SAMPLE_BRAND_KIT: BrandKit = {
  id: 'bk-riihimaki-default',
  name: 'Riihimäen seurakunta — Virallinen Brändikitti',
  primaryColors: ['#0D2C54', '#F4B41A', '#F8F9FA', '#2B4C7E', '#EAE6DF', '#121826'],
  fonts: [
    { name: 'Otsikot ja nostot', family: 'Lora', style: 'Serif (Klassinen, arvokas)' },
    {
      name: 'Leipäteksti ja käyttöliittymä',
      family: 'Inter',
      style: 'Sans-serif (Moderni, selkeä)',
    },
  ],
  guidelines:
    'Riihimäen seurakunnan visuaalinen ilme rakentuu perinteikkään laivastonsinisen (#0D2C54) ja juhlavan kirkkokullan (#F4B41A) harmonialle. Logoja tulee aina käyttää riittävällä suoja-alueella. Vektori-SVG on ensisijainen digitaalisissa julkaisuissa ja painotuotteissa.',
};

const LOGO_NAVY_SVG = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 180" width="600" height="180">
  <rect width="100%" height="100%" fill="#F8F9FA" rx="12"/>
  <g transform="translate(30, 20)">
    <!-- Church Cross & Flame Symbol -->
    <circle cx="70" cy="70" r="60" fill="#0D2C54" opacity="0.08"/>
    <path d="M 70 20 L 70 120 M 40 50 L 100 50" stroke="#0D2C54" stroke-width="8" stroke-linecap="round"/>
    <path d="M 70 30 Q 88 55 70 85 Q 52 55 70 30 Z" fill="#F4B41A"/>
    <!-- Typography -->
    <text x="160" y="70" font-family="'Lora', serif" font-size="34" font-weight="700" fill="#0D2C54">Riihimäen</text>
    <text x="160" y="110" font-family="'Lora', serif" font-size="28" font-weight="500" fill="#2B4C7E" letter-spacing="1.5">seurakunta</text>
  </g>
</svg>
`);

const LOGO_DARK_SVG = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 180" width="600" height="180">
  <rect width="100%" height="100%" fill="#0D2C54" rx="12"/>
  <g transform="translate(30, 20)">
    <circle cx="70" cy="70" r="60" fill="#FFFFFF" opacity="0.1"/>
    <path d="M 70 20 L 70 120 M 40 50 L 100 50" stroke="#F8F9FA" stroke-width="8" stroke-linecap="round"/>
    <path d="M 70 30 Q 88 55 70 85 Q 52 55 70 30 Z" fill="#F4B41A"/>
    <text x="160" y="70" font-family="'Lora', serif" font-size="34" font-weight="700" fill="#F8F9FA">Riihimäen</text>
    <text x="160" y="110" font-family="'Lora', serif" font-size="28" font-weight="500" fill="#F4B41A" letter-spacing="1.5">seurakunta</text>
  </g>
</svg>
`);

const LOGO_MONO_BLACK_SVG = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 180" width="600" height="180">
  <rect width="100%" height="100%" fill="#FFFFFF" rx="12" stroke="#E2E8F0" stroke-width="2"/>
  <g transform="translate(30, 20)">
    <circle cx="70" cy="70" r="60" fill="#000000" opacity="0.05"/>
    <path d="M 70 20 L 70 120 M 40 50 L 100 50" stroke="#121826" stroke-width="8" stroke-linecap="round"/>
    <text x="160" y="70" font-family="'Lora', serif" font-size="34" font-weight="700" fill="#121826">Riihimäen</text>
    <text x="160" y="110" font-family="'Lora', serif" font-size="28" font-weight="500" fill="#121826" letter-spacing="1.5">seurakunta</text>
  </g>
</svg>
`);

const DOVE_EMBLEM_SVG = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <rect width="100%" height="100%" fill="#0D2C54" rx="20"/>
  <circle cx="200" cy="200" r="160" fill="#2B4C7E" opacity="0.5"/>
  <g transform="translate(100, 100) scale(0.5)">
    <!-- Liturgical Dove & Flame -->
    <path d="M200 40 C140 100 80 160 80 240 C80 320 160 360 200 360 C240 360 320 320 320 240 C320 160 260 100 200 40 Z" fill="none" stroke="#F4B41A" stroke-width="12"/>
    <path d="M120 180 Q200 240 280 180 Q200 300 120 180 Z" fill="#F8F9FA"/>
    <circle cx="200" cy="140" r="22" fill="#F4B41A"/>
  </g>
  <text x="200" y="340" text-anchor="middle" font-family="'Lora', serif" font-size="20" fill="#F8F9FA" letter-spacing="2">PYHÄ HENKI &amp; TOIVO</text>
</svg>
`);

const STAR_ADVENT_SVG = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <defs>
    <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#F4B41A" stop-opacity="0.8"/>
      <stop offset="100%" stop-color="#0D2C54" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="#0D2C54" rx="20"/>
  <circle cx="200" cy="190" r="140" fill="url(#starGlow)"/>
  <!-- Eight-pointed Bethlehem Star -->
  <g transform="translate(200, 190)">
    <path d="M 0 -110 L 15 -25 L 110 0 L 25 15 L 0 110 L -15 25 L -110 0 L -25 -15 Z" fill="#F4B41A"/>
    <path d="M 0 -80 L 10 -15 L 80 0 L 15 10 L 0 80 L -10 15 L -80 0 L -15 -10 Z" fill="#FFFFFF"/>
    <circle cx="0" cy="0" r="12" fill="#0D2C54"/>
  </g>
  <text x="200" y="345" text-anchor="middle" font-family="'Lora', serif" font-size="20" fill="#F8F9FA" letter-spacing="2">ADVENTTI JA JOULU</text>
</svg>
`);

const CHALICE_BREAD_SVG = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <rect width="100%" height="100%" fill="#F8F9FA" rx="20" stroke="#E2E8F0" stroke-width="2"/>
  <g transform="translate(200, 190)">
    <!-- Chalice -->
    <path d="M -50 -70 Q 0 -50 50 -70 L 45 -10 Q 35 40 0 45 Q -35 40 -45 -10 Z" fill="#F4B41A"/>
    <path d="M -12 45 L -12 80 L -40 100 L 40 100 L 12 80 L 12 45 Z" fill="#D4AF37"/>
    <!-- Host / Bread -->
    <circle cx="0" cy="-90" r="32" fill="#FFFFFF" stroke="#D4AF37" stroke-width="4"/>
    <path d="M 0 -105 L 0 -75 M -15 -90 L 15 -90" stroke="#0D2C54" stroke-width="3"/>
  </g>
  <text x="200" y="345" text-anchor="middle" font-family="'Lora', serif" font-size="20" fill="#0D2C54" letter-spacing="2">EHTOOLLINEN</text>
</svg>
`);

const EASTER_SUN_SVG = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <rect width="100%" height="100%" fill="#2B4C7E" rx="20"/>
  <!-- Rising Sun and Empty Tomb Outline -->
  <circle cx="200" cy="180" r="65" fill="#F4B41A"/>
  <!-- Rays -->
  <g stroke="#F8F9FA" stroke-width="5" stroke-linecap="round">
    <line x1="200" y1="80" x2="200" y2="95"/>
    <line x1="200" y1="265" x2="200" y2="280"/>
    <line x1="100" y1="180" x2="115" y2="180"/>
    <line x1="285" y1="180" x2="300" y2="180"/>
    <line x1="130" y1="110" x2="142" y2="122"/>
    <line x1="258" y1="238" x2="270" y2="250"/>
    <line x1="130" y1="250" x2="142" y2="238"/>
    <line x1="258" y1="122" x2="270" y2="110"/>
  </g>
  <!-- Hill and tomb silhouette -->
  <path d="M 50 320 Q 200 240 350 320 L 350 360 L 50 360 Z" fill="#0D2C54"/>
  <ellipse cx="200" cy="290" rx="30" ry="25" fill="#121826"/>
  <text x="200" y="375" text-anchor="middle" font-family="'Lora', serif" font-size="19" fill="#F4B41A" letter-spacing="2">PÄÄSIÄISRIEMU</text>
</svg>
`);

const CHURCH_PHOTO_SVG = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
  <defs>
    <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0D2C54"/>
      <stop offset="60%" stop-color="#2B4C7E"/>
      <stop offset="100%" stop-color="#EAE6DF"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#skyGrad)"/>
  <!-- Church tower silhouette (Riihimäki Central Church) -->
  <polygon points="400,60 380,260 420,260" fill="#121826"/>
  <line x1="400" y1="35" x2="400" y2="60" stroke="#F4B41A" stroke-width="4"/>
  <line x1="390" y1="45" x2="410" y2="45" stroke="#F4B41A" stroke-width="4"/>
  <rect x="360" y="260" width="80" height="150" fill="#1E293B"/>
  <polygon points="260,280 360,260 360,410 260,410" fill="#0F172A"/>
  <polygon points="440,260 540,280 540,410 440,410" fill="#334155"/>
  <!-- Trees and foreground -->
  <path d="M 0 420 Q 250 380 500 410 T 800 400 L 800 500 L 0 500 Z" fill="#0D2C54"/>
  <text x="40" y="465" font-family="'Lora', serif" font-size="24" fill="#F8F9FA">Keskuskirkko syysillassa</text>
  <text x="40" y="488" font-family="'Inter', sans-serif" font-size="14" fill="#F4B41A">Riihimäen seurakunta • Valokuva-arkisto</text>
</svg>
`);

const CANDLE_PHOTO_SVG = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
  <defs>
    <radialGradient id="candleLight" cx="400" cy="180" r="300" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F4B41A" stop-opacity="0.9"/>
      <stop offset="35%" stop-color="#F4B41A" stop-opacity="0.3"/>
      <stop offset="100%" stop-color="#0B132B" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="#0B132B"/>
  <circle cx="400" cy="180" r="300" fill="url(#candleLight)"/>
  <!-- Candle flame -->
  <path d="M 400 130 C 420 160 415 190 400 210 C 385 190 380 160 400 130 Z" fill="#FFFFFF"/>
  <path d="M 400 145 C 412 170 410 190 400 205 C 390 190 388 170 400 145 Z" fill="#F4B41A"/>
  <!-- Candle body -->
  <rect x="382" y="210" width="36" height="180" fill="#F8F9FA" rx="4"/>
  <!-- Open Bible below -->
  <path d="M 220 370 Q 400 395 580 370 L 590 430 Q 400 455 210 430 Z" fill="#EAE6DF"/>
  <line x1="400" y1="382" x2="400" y2="442" stroke="#64748B" stroke-width="3"/>
  <text x="40" y="475" font-family="'Lora', serif" font-size="22" fill="#F8F9FA">Hartauskynttilä ja pyhä kirja</text>
</svg>
`);

export const SAMPLE_ASSETS: Asset[] = [
  {
    id: 'asset-logo-navy',
    title: 'Riihimäen seurakunta — Päälogo (Vaalea tausta)',
    description:
      'Virallinen vaakasuora päälogo seurakunnan sinisellä tekstillä ja kultaisella liekillä.',
    format: 'svg',
    kind: 'logo',
    mimeType: 'image/svg+xml',
    fileName: 'riksunsrk-logo-vaalea.svg',
    fileSizeBytes: '14280',
    width: 600,
    height: 180,
    aspectRatio: '10:3',
    dominantColors: ['#0D2C54', '#F4B41A', '#F8F9FA'],
    isBrandAsset: true,
    tags: ['logo', 'virallinen', 'vaalea', 'päälogo', 'vektori'],
    status: 'published',
    createdAt: '2026-11-20T08:00:00Z',
    previewUrl: LOGO_NAVY_SVG,
    originalDownloadUrl: LOGO_NAVY_SVG,
    variants: [
      {
        variantType: 'thumb_320',
        format: 'webp',
        width: 320,
        height: 96,
        fileSizeBytes: '8200',
        url: LOGO_NAVY_SVG,
      },
      {
        variantType: 'preview_1080p',
        format: 'webp',
        width: 1080,
        height: 324,
        fileSizeBytes: '24100',
        url: LOGO_NAVY_SVG,
      },
      {
        variantType: 'aspect_16_9',
        format: 'webp',
        width: 1920,
        height: 1080,
        fileSizeBytes: '38200',
        url: LOGO_NAVY_SVG,
      },
      {
        variantType: 'aspect_1_1',
        format: 'webp',
        width: 1080,
        height: 1080,
        fileSizeBytes: '31400',
        url: LOGO_NAVY_SVG,
      },
    ],
  },
  {
    id: 'asset-logo-dark',
    title: 'Riihimäen seurakunta — Päälogo (Tumma tausta)',
    description:
      'Virallinen vaakasuora päälogo tummansiniselle taustalle valkoisella ja kultaisella tekstillä.',
    format: 'svg',
    kind: 'logo',
    mimeType: 'image/svg+xml',
    fileName: 'riksunsrk-logo-tumma.svg',
    fileSizeBytes: '15120',
    width: 600,
    height: 180,
    aspectRatio: '10:3',
    dominantColors: ['#0D2C54', '#FFFFFF', '#F4B41A'],
    isBrandAsset: true,
    tags: ['logo', 'tumma', 'vektori', 'brändi'],
    status: 'published',
    createdAt: '2026-11-20T08:10:00Z',
    previewUrl: LOGO_DARK_SVG,
    originalDownloadUrl: LOGO_DARK_SVG,
    variants: [
      {
        variantType: 'thumb_320',
        format: 'webp',
        width: 320,
        height: 96,
        fileSizeBytes: '8400',
        url: LOGO_DARK_SVG,
      },
      {
        variantType: 'preview_1080p',
        format: 'webp',
        width: 1080,
        height: 324,
        fileSizeBytes: '25200',
        url: LOGO_DARK_SVG,
      },
    ],
  },
  {
    id: 'asset-logo-mono',
    title: 'Riihimäen seurakunta — Monokromi musta logo',
    description: 'Yksivärinen mustavalkoversio lehti-ilmoituksiin ja mustavalkotulosteisiin.',
    format: 'svg',
    kind: 'logo',
    mimeType: 'image/svg+xml',
    fileName: 'riksunsrk-logo-monochrome.svg',
    fileSizeBytes: '11200',
    width: 600,
    height: 180,
    aspectRatio: '10:3',
    dominantColors: ['#121826', '#FFFFFF'],
    isBrandAsset: true,
    tags: ['logo', 'monokromi', 'mustavalkoinen', 'printti'],
    status: 'published',
    createdAt: '2026-11-20T08:20:00Z',
    previewUrl: LOGO_MONO_BLACK_SVG,
    originalDownloadUrl: LOGO_MONO_BLACK_SVG,
  },
  {
    id: 'asset-dove-emblem',
    title: 'Liturginen kyyhky ja risti — Pyhä Henki',
    description:
      'Seurakunnan seremoniallinen kyyhkytunnus kastetodistuksiin ja konfirmaatiomateriaaleihin.',
    format: 'svg',
    kind: 'symbol',
    mimeType: 'image/svg+xml',
    fileName: 'liturginen-kyyhky.svg',
    fileSizeBytes: '18500',
    width: 400,
    height: 400,
    aspectRatio: '1:1',
    dominantColors: ['#0D2C54', '#F4B41A', '#F8F9FA'],
    isBrandAsset: true,
    tags: ['symboli', 'kyyhky', 'kaste', 'konfirmaatio', 'vektori'],
    status: 'published',
    createdAt: '2026-11-21T10:00:00Z',
    previewUrl: DOVE_EMBLEM_SVG,
    originalDownloadUrl: DOVE_EMBLEM_SVG,
  },
  {
    id: 'asset-advent-star',
    title: 'Betlehemin tähti — Adventti ja Joulu',
    description: 'Kirkkovuoden joulu- ja adventtikauden kultainen kahdeksankulmainen tähti.',
    format: 'svg',
    kind: 'symbol',
    mimeType: 'image/svg+xml',
    fileName: 'adventtitahti.svg',
    fileSizeBytes: '16200',
    width: 400,
    height: 400,
    aspectRatio: '1:1',
    dominantColors: ['#0D2C54', '#F4B41A', '#FFFFFF'],
    isBrandAsset: true,
    tags: ['symboli', 'kirkkovuosi', 'adventti', 'joulu', 'tähti'],
    status: 'published',
    createdAt: '2026-11-21T11:00:00Z',
    previewUrl: STAR_ADVENT_SVG,
    originalDownloadUrl: STAR_ADVENT_SVG,
  },
  {
    id: 'asset-chalice',
    title: 'Ehtoollisen leipä ja kalkki',
    description: 'Liturginen vektorigrafiikka jumalanpalveluslehtisiin ja ehtoollisopetukseen.',
    format: 'png',
    kind: 'symbol',
    mimeType: 'image/png',
    fileName: 'ehtoolliskalkki.png',
    fileSizeBytes: '32400',
    width: 400,
    height: 400,
    aspectRatio: '1:1',
    dominantColors: ['#F4B41A', '#0D2C54', '#F8F9FA'],
    isBrandAsset: true,
    tags: ['symboli', 'ehtoollinen', 'leipä', 'kalkki', 'läpinäkyvä'],
    status: 'published',
    createdAt: '2026-11-22T09:30:00Z',
    previewUrl: CHALICE_BREAD_SVG,
    originalDownloadUrl: CHALICE_BREAD_SVG,
  },
  {
    id: 'asset-easter-sun',
    title: 'Pääsiäisaamun aurinko ja tyhjä hauta',
    description: 'Pääsiäisjakson ilosanomasymboli seurakunnan lehdille ja sosiaaliseen mediaan.',
    format: 'svg',
    kind: 'symbol',
    mimeType: 'image/svg+xml',
    fileName: 'paasiaisaurinko.svg',
    fileSizeBytes: '14800',
    width: 400,
    height: 400,
    aspectRatio: '1:1',
    dominantColors: ['#2B4C7E', '#F4B41A', '#0D2C54'],
    isBrandAsset: true,
    tags: ['symboli', 'pääsiäinen', 'aurinko', 'vektori'],
    status: 'published',
    createdAt: '2026-11-22T14:15:00Z',
    previewUrl: EASTER_SUN_SVG,
    originalDownloadUrl: EASTER_SUN_SVG,
  },
  {
    id: 'asset-church-evening',
    title: 'Riihimäen keskuskirkko syysillassa',
    description: 'Arkkitehtoninen maisemavalokuva kellotornista ja kirkkopuistosta.',
    format: 'webp',
    kind: 'photo',
    mimeType: 'image/webp',
    fileName: 'keskuskirkko-syysilta.webp',
    fileSizeBytes: '428900',
    width: 800,
    height: 500,
    aspectRatio: '16:10',
    dominantColors: ['#0D2C54', '#2B4C7E', '#EAE6DF', '#F4B41A'],
    isBrandAsset: false,
    tags: ['valokuva', 'kirkko', 'keskuskirkko', 'arkkitehtuuri', 'syksy'],
    status: 'published',
    createdAt: '2026-11-23T16:00:00Z',
    previewUrl: CHURCH_PHOTO_SVG,
    originalDownloadUrl: CHURCH_PHOTO_SVG,
  },
  {
    id: 'asset-candle-bible',
    title: 'Hartauskynttilä ja avoin Raamattu',
    description: 'Tunnelmallinen lähikuva kynttilänvalosta hartaushetkiin ja viestintään.',
    format: 'jpeg',
    kind: 'photo',
    mimeType: 'image/jpeg',
    fileName: 'hartauskynttila.jpg',
    fileSizeBytes: '312400',
    width: 800,
    height: 500,
    aspectRatio: '16:10',
    dominantColors: ['#0B132B', '#F4B41A', '#EAE6DF'],
    isBrandAsset: false,
    tags: ['valokuva', 'kynttilä', 'raamattu', 'hartaus', 'tunnelma'],
    status: 'published',
    createdAt: '2026-11-24T09:20:00Z',
    previewUrl: CANDLE_PHOTO_SVG,
    originalDownloadUrl: CANDLE_PHOTO_SVG,
  },
];

export const SAMPLE_USAGE_LOGS: UsageLog[] = [
  {
    id: 'log-101',
    assetId: 'asset-logo-navy',
    assetTitle: 'Riihimäen seurakunta — Päälogo (Vaalea tausta)',
    assetFormat: 'svg',
    channel: 'Canva',
    canvaDesignId: 'DAFk8s9Lx12',
    canvaDesignTitle: 'Joululehti 2026 — Kansisivu',
    userName: 'Kati Viestintäsuunnittelija',
    userEmail: 'viestinta@riihimaenseurakunta.fi',
    notified: true,
    timestamp: '2026-11-25T14:45:00Z',
  },
  {
    id: 'log-102',
    assetId: 'asset-advent-star',
    assetTitle: 'Betlehemin tähti — Adventti ja Joulu',
    assetFormat: 'svg',
    channel: 'Canva',
    canvaDesignId: 'DAG4mP19e8',
    canvaDesignTitle: 'Adventtikonsertti Instagram Postaus (1080x1080)',
    userName: 'Kati Viestintäsuunnittelija',
    userEmail: 'viestinta@riihimaenseurakunta.fi',
    notified: true,
    timestamp: '2026-11-25T13:10:00Z',
  },
  {
    id: 'log-103',
    assetId: 'asset-dove-emblem',
    assetTitle: 'Liturginen kyyhky ja risti — Pyhä Henki',
    assetFormat: 'svg',
    channel: 'Print',
    canvaDesignId: 'DAP72kLm9',
    canvaDesignTitle: 'Konfirmaatiotodistus A4 (Painoversio)',
    userName: 'Pastori Juha',
    userEmail: 'juha.pastori@riihimaenseurakunta.fi',
    notified: true,
    timestamp: '2026-11-25T11:05:00Z',
  },
  {
    id: 'log-104',
    assetId: 'asset-church-evening',
    assetTitle: 'Riihimäen keskuskirkko syysillassa',
    assetFormat: 'webp',
    channel: 'Web',
    canvaDesignTitle: 'Kotisivujen uutisartikkeli: Syksyn toimintakausi alkaa',
    userName: 'Web-ylläpitäjä',
    userEmail: 'web@riihimaenseurakunta.fi',
    notified: false,
    timestamp: '2026-11-24T16:20:00Z',
  },
  {
    id: 'log-105',
    assetId: 'asset-logo-dark',
    assetTitle: 'Riihimäen seurakunta — Päälogo (Tumma tausta)',
    assetFormat: 'svg',
    channel: 'Canva',
    canvaDesignId: 'DAE90qPls4',
    canvaDesignTitle: 'YouTube Suoratoisto: Messu sunnuntaina klo 10',
    userName: 'AV-tiimi',
    userEmail: 'av@riihimaenseurakunta.fi',
    notified: true,
    timestamp: '2026-11-24T10:15:00Z',
  },
];
