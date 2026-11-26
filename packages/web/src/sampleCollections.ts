import type { Collection } from './types.js';

export const INITIAL_COLLECTIONS: Collection[] = [
  {
    id: 'col-official-logos',
    name: 'Viralliset logot ja tunnukset',
    type: 'brand_kit',
    description: 'Seurakunnan kirkko-vaakalogot ja kirkon yhteinen ympyrälogo.',
    ownerId: 'usr-default-me',
    ownerName: 'Viestintäpäällikkö',
    assetIds: ['asset-logo-navy', 'asset-logo-dark', 'asset-logo-mono'],
  },
  {
    id: 'col-church-year',
    name: 'Kirkkovuosi & Liturgia (Adventti & Joulu)',
    type: 'church_year',
    description: 'Kirkkovuoden teema-grafiikat, tähdet ja liturgiset symbolit.',
    ownerId: 'usr-pastori-juha',
    ownerName: 'Pastori Juha',
    assetIds: ['asset-advent-star', 'asset-dove-emblem', 'asset-chalice'],
  },
  {
    id: 'col-photos',
    name: 'Valokuvat & Toimintaympäristöt',
    type: 'curated',
    description: 'Riihimäen keskuskirkko, tilaisuudet ja hartaushetket.',
    ownerId: 'usr-valokuvaaja',
    ownerName: 'Kati Viestintäsuunnittelija',
    assetIds: ['asset-church-evening', 'asset-candle-bible'],
  },
];
