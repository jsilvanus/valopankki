import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './App.js';
import { getAssetVariantUrl } from './components/AssetDetailModal.js';
import type { Asset } from './types.js';

describe('Web App Component', () => {
  it('renders without crashing', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('Valopankki');
    expect(html).toContain('Riihimäen seurakunta');
  });

  it('resolves a download URL for each generated variant', () => {
    const asset = {
      id: 'asset-1',
      title: 'Test',
      format: 'png',
      kind: 'graphic',
      mimeType: 'image/png',
      fileName: 'test.png',
      fileSizeBytes: '100',
      isBrandAsset: false,
      tags: [],
      status: 'published',
      createdAt: '2026-12-12T00:00:00Z',
      variantUrls: [
        {
          type: 'thumb_320',
          format: 'webp',
          width: 320,
          height: 320,
          url: '/variants/thumb.webp',
        },
      ],
      variants: [
        {
          variantType: 'preview_1080p',
          format: 'webp',
          width: 1920,
          height: 1080,
          fileSizeBytes: '100',
          url: '/variants/preview.webp',
        },
      ],
    } satisfies Asset;

    expect(getAssetVariantUrl(asset, 'thumb_320')).toBe('/variants/thumb.webp');
    expect(getAssetVariantUrl(asset, 'preview_1080p')).toBe('/variants/preview.webp');
  });
});
