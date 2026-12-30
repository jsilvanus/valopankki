import JSZip from 'jszip';
import type { Asset } from '../types.js';
import { fetchOriginalDownloadUrl } from '../api.js';

export interface ValoPackageManifest {
  version: string;
  format: 'valopankki-package';
  parishSlug?: string | undefined;
  parishName?: string | undefined;
  exportedAt?: string | undefined;
  bundleTitle?: string | undefined;
  description?: string | undefined;
  assets: {
    file: string;
    title: string;
    description?: string | undefined;
    format: 'svg' | 'png' | 'jpeg' | 'webp' | 'wegra';
    kind: 'logo' | 'symbol' | 'graphic' | 'photo' | 'badge';
    isBrandAsset: boolean;
    isPersonal?: boolean | undefined;
    photographer?: string | undefined;
    tags?: string[] | undefined;
    dominantColors?: string[] | undefined;
    aspectRatio?: string | undefined;
    width?: number | undefined;
    height?: number | undefined;
  }[];
}

export async function parseValoBundle(file: File): Promise<Asset[]> {
  const zip = await JSZip.loadAsync(file);

  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) {
    throw new Error('Virheellinen .valo-paketti: manifest.json puuttuu.');
  }

  const manifestText = await manifestFile.async('text');
  const manifest: ValoPackageManifest = JSON.parse(manifestText);

  if (!manifest.assets || !Array.isArray(manifest.assets)) {
    throw new Error('Virheellinen .valo-paketti: ei aineistomääritelmiä.');
  }

  const extractedAssets: Asset[] = [];

  for (const item of manifest.assets) {
    const assetFile = zip.file(item.file);
    if (!assetFile) {
      console.warn(`Tiedostoa ${item.file} ei löytynyt .valo-paketista`);
      continue;
    }

    let mimeType = 'image/png';
    if (item.format === 'svg') mimeType = 'image/svg+xml';
    else if (item.format === 'jpeg') mimeType = 'image/jpeg';
    else if (item.format === 'webp') mimeType = 'image/webp';
    else if (item.format === 'wegra') mimeType = 'application/vnd.wegra+zip';

    const base64 = await assetFile.async('base64');
    const dataUrl = `data:${mimeType};base64,${base64}`;

    const newAsset: Asset = {
      id: `valo-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      title: item.title,
      description: item.description,
      format: item.format,
      kind: item.kind,
      mimeType,
      fileName: item.file,
      fileSizeBytes: String(base64.length),
      width: item.width,
      height: item.height,
      aspectRatio: item.aspectRatio,
      dominantColors: item.dominantColors || [],
      tags: item.tags || ['valo-bundle'],
      status: 'published',
      isBrandAsset: !!item.isBrandAsset,
      isPersonal: !!item.isPersonal,
      photographer: item.photographer || 'Riihimäen seurakunta',
      createdAt: new Date().toISOString(),
      previewUrl: dataUrl,
      originalDownloadUrl: dataUrl,
    };

    extractedAssets.push(newAsset);
  }

  return extractedAssets;
}

export async function exportValoBundle(
  assets: Asset[],
  bundleTitle: string,
  parishName: string = 'Riihimäen seurakunta',
  parishSlug: string = 'riihimaki',
): Promise<Blob> {
  const zip = new JSZip();

  const manifest: ValoPackageManifest = {
    version: '1.0.0',
    format: 'valopankki-package',
    parishSlug,
    parishName,
    exportedAt: new Date().toISOString(),
    bundleTitle,
    description: `Valopankki-vienti kokoelmasta "${bundleTitle}" (${assets.length} kohdetta)`,
    assets: assets.map((a) => ({
      file: a.fileName || `${a.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.${a.format}`,
      title: a.title,
      description: a.description,
      format: a.format,
      kind: a.kind,
      isBrandAsset: a.isBrandAsset,
      isPersonal: a.isPersonal,
      photographer: a.photographer,
      tags: a.tags,
      dominantColors: a.dominantColors,
      aspectRatio: a.aspectRatio,
      width: a.width,
      height: a.height,
    })),
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  for (let i = 0; i < assets.length; i++) {
    const asset = assets[i]!;
    const fileName =
      asset.fileName || `${asset.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.${asset.format}`;

    // The package holds the original, never the 320 px thumbnail. Without a link to the original,
    // the placeholder below is used, the same as for a failed download.
    const url = await fetchOriginalDownloadUrl(asset).catch(() => undefined);
    if (!url) {
      console.warn(`No original download address for ${asset.title}`);
      const placeholder = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><text x="20" y="50">${asset.title}</text></svg>`;
      zip.file(fileName, placeholder);
      continue;
    }
    if (url.startsWith('data:')) {
      const parts = url.split(',');
      const base64Data = parts[1] || '';
      zip.file(fileName, base64Data, { base64: true });
    } else {
      try {
        const response = await fetch(url);
        const arrayBuffer = await response.arrayBuffer();
        zip.file(fileName, arrayBuffer);
      } catch (err) {
        console.warn(`Could not fetch asset binary for ${asset.title}:`, err);
        // Fallback: minimal valid SVG placeholder
        const placeholder = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><text x="20" y="50">${asset.title}</text></svg>`;
        zip.file(fileName, placeholder);
      }
    }
  }

  return await zip.generateAsync({ type: 'blob' });
}
