# Valopankki — Canva API Endpoint Contract (`/api/canva/v1`)

This document defines the REST API contract between **Valopankki** and the **Canva companion application** (`dev/canva-pieco-app`).

The Canva dev agent can use this contract directly to implement the client service (`valopankki-api.mjs`) and UI components in Canva.

---

## 1. Overview & Connection Details

- **Base Path:** `/api/canva/v1`
- **Default Local URL:** `http://localhost:3000/api/canva/v1`
- **Staging URL:** `https://kehitys.riihimaenseurakunta.fi/valopankki/api/canva/v1`
- **Production URL:** `https://valopankki.riihimaenseurakunta.fi/api/canva/v1`
- **CORS:** All `/api/canva/v1/*` routes allow requests from Canva iframe origins (`https://app-*.canva-apps.com` and `https://*.canva-apps.com`) with `OPTIONS` preflight support.

---

## 2. Authentication & Authorization

All endpoints (except health checks) require a valid **Tunnus OIDC Bearer token**:

```http
Authorization: Bearer <tunnus_access_token>
```

### Access Control & Groups

Valopankki extracts user identity and tenant context from the token's `groups` claim:

```text
[parish/<parish-slug>/]valopankki-<collection>-<rightslevel>
```

- Minimum required right for Canva operations: `valopankki-*-viewer` or `valopankki-brand-viewer`.
- If the token contains multiple parish scopes, client requests can specify `X-Parish-Slug: riihimaki` (optional; defaults to the primary parish claim).

---

## 3. Endpoints

### 3.1 `GET /api/canva/v1/brand-kit`

Retrieves the active brand kit for the tenant (parish colors, primary logos, fonts, and quick-access graphics).

#### Request

```http
GET /api/canva/v1/brand-kit HTTP/1.1
Authorization: Bearer <token>
```

#### Response (`200 OK`)

```json
{
  "id": "b08a9c2e-f782-441d-91b7-a36c61fcf110",
  "parishName": "Riihimäen seurakunta",
  "parishSlug": "riihimaki",
  "colors": [
    { "name": "Pääväri (Tummansininen)", "hex": "#0D2C54", "role": "primary" },
    { "name": "Kultakeltainen", "hex": "#F4B41A", "role": "secondary" },
    { "name": "Murrettu valkoinen", "hex": "#F8F9FA", "role": "background" }
  ],
  "fonts": [
    { "name": "Heading Font", "family": "Lora", "style": "serif" },
    { "name": "Body Font", "family": "Inter", "style": "sans-serif" }
  ],
  "logos": [
    {
      "assetId": "a11b8b2e-2a2b-4d44-9333-e7f0b5d90101",
      "title": "Päälogo vaakasuora (Väri)",
      "format": "svg",
      "mimeType": "image/svg+xml",
      "thumbnailUrl": "https://valopankki.riihimaenseurakunta.fi/api/canva/v1/assets/a11b8b2e-2a2b-4d44-9333-e7f0b5d90101/thumbnail",
      "useUrl": "https://valopankki.riihimaenseurakunta.fi/api/canva/v1/assets/a11b8b2e-2a2b-4d44-9333-e7f0b5d90101/use"
    },
    {
      "assetId": "a11b8b2e-2a2b-4d44-9333-e7f0b5d90102",
      "title": "Päälogo valkoinen (Negatiivi)",
      "format": "svg",
      "mimeType": "image/svg+xml",
      "thumbnailUrl": "https://valopankki.riihimaenseurakunta.fi/api/canva/v1/assets/a11b8b2e-2a2b-4d44-9333-e7f0b5d90102/thumbnail",
      "useUrl": "https://valopankki.riihimaenseurakunta.fi/api/canva/v1/assets/a11b8b2e-2a2b-4d44-9333-e7f0b5d90102/use"
    }
  ]
}
```

---

### 3.2 `GET /api/canva/v1/collections`

Lists thematic collections and folders (e.g. "Kirkkovuoden symbolit", "Tapahtumat 2026", "Logot ja tunnukset").

#### Request

```http
GET /api/canva/v1/collections?type=curated HTTP/1.1
Authorization: Bearer <token>
```

#### Query Parameters

| Parameter | Type   | Required | Description                                                                      |
| :-------- | :----- | :------- | :------------------------------------------------------------------------------- |
| `type`    | string | No       | Filter by type: `brand_kit`, `church_year`, `curated`, or `all` (default: `all`) |

#### Response (`200 OK`)

```json
{
  "collections": [
    {
      "id": "c19a9c2e-441d-441d-91b7-a36c61fcf201",
      "name": "Kirkkovuoden symbolit ja grafiikat",
      "type": "church_year",
      "assetCount": 42,
      "coverThumbnailUrl": "https://valopankki.riihimaenseurakunta.fi/api/canva/v1/assets/c19a9c2e/thumbnail"
    },
    {
      "id": "c19a9c2e-441d-441d-91b7-a36c61fcf202",
      "name": "Logot ja typografia",
      "type": "brand_kit",
      "assetCount": 18,
      "coverThumbnailUrl": "https://valopankki.riihimaenseurakunta.fi/api/canva/v1/assets/c19a9c2f/thumbnail"
    }
  ]
}
```

---

### 3.2a `POST /api/canva/v1/collections` (Create a Collection by Name)

Creates a collection in the caller's parish. The parish comes from the caller's validated rights, never from the request body.

- `isPrivate: false` (default) makes a shared collection. Requires the `editor` right in that parish.
- `isPrivate: true` makes a private collection, owned by the caller and visible only to them. Needs only the `viewer` right.
- `201 Created` with `{ id, name, type: "curated", isPrivate, description, ownerId }`.
- `409 Conflict` with `code: "COLLECTION_NAME_TAKEN"` and the existing `collection` when a name the caller can see is already used (case-insensitive). Pick the existing one instead of retrying.
- `400` for a blank name.
- `403` with `code: "INSUFFICIENT_RIGHTS"` for a shared collection without the editor right.

```http
POST /api/canva/v1/collections HTTP/1.1
Authorization: Bearer <token>
Content-Type: application/json

{ "name": "Pääsiäisen kuvat 2027", "description": "Valokuvat pääsiäiskirkkoon", "isPrivate": false }
```

### 3.3 `GET /api/canva/v1/assets`

Searches and lists assets for display in Canva's sidebar media grid.

#### Request

```http
GET /api/canva/v1/assets?search=risti&format=svg&limit=20 HTTP/1.1
Authorization: Bearer <token>
```

#### Query Parameters

| Parameter      | Type    | Required | Description                                           |
| :------------- | :------ | :------- | :---------------------------------------------------- |
| `search`       | string  | No       | Search text (matches title, description, tags)        |
| `kind`         | string  | No       | Filter: `logo`, `symbol`, `graphic`, `photo`, `badge` |
| `format`       | string  | No       | Filter: `svg`, `png`, `jpeg`, `webp`                  |
| `collectionId` | UUID    | No       | Filter by collection                                  |
| `brandKitOnly` | boolean | No       | If `true`, only returns official brand assets         |
| `page`         | integer | No       | Default: `1`                                          |
| `limit`        | integer | No       | Default: `20`, max `50`                               |

#### Response (`200 OK`)

```json
{
  "items": [
    {
      "id": "d71b8b2e-2a2b-4d44-9333-e7f0b5d90301",
      "title": "Pääsiäisen ristisymboli",
      "kind": "symbol",
      "format": "svg",
      "mimeType": "image/svg+xml",
      "isBrandAsset": true,
      "width": 1200,
      "height": 1200,
      "aspectRatio": 1.0,
      "tags": ["pääsiäinen", "risti", "kirkkovuosi", "vektori"],
      "dominantColors": ["#FFFFFF", "#F4B41A"],
      "thumbnailUrl": "https://valopankki.riihimaenseurakunta.fi/api/canva/v1/assets/d71b8b2e-2a2b-4d44-9333-e7f0b5d90301/thumbnail",
      "useUrl": "https://valopankki.riihimaenseurakunta.fi/api/canva/v1/assets/d71b8b2e-2a2b-4d44-9333-e7f0b5d90301/use",
      "createdAt": "2026-11-20T10:15:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

---

### 3.4 `GET /api/canva/v1/assets/:id/thumbnail`

Returns the lightweight (320px width) thumbnail image for the Canva side panel grid.

#### Request

```http
GET /api/canva/v1/assets/d71b8b2e-2a2b-4d44-9333-e7f0b5d90301/thumbnail HTTP/1.1
Authorization: Bearer <token>
```

#### Response (`200 OK` or `302 Found`)

- **Headers:** `Content-Type: image/webp` (or `image/png`), `Cache-Control: public, max-age=86400, stale-while-revalidate=604800`
- **Body:** Binary thumbnail image bytes (or 302 redirect to signed S3 CDN URL).

---

### 3.5 `POST /api/canva/v1/assets/:id/use` (Insert & Track Usage)

**Called by the Canva app when the user selects or inserts an asset into their design, or when reporting an individual asset export.**

This endpoint serves two critical purposes:

1. **Records an immutable entry** in `AssetUsageLog` capturing the Canva context (`designId`, `designTitle`, timestamp, user) and the specific lifecycle phase:
   - `action: "inserted"`: Asset inserted onto the Canva design canvas.
   - `action: "exported"`: Design containing the asset was exported / published (to PiProgram, Sissi, ATEM, or downloaded).
2. **Returns the high-resolution master asset metadata & download URL** for Canva's `@canva/asset` `upload()` API or direct element placement.

#### Request (Insertion onto Canvas)

```http
POST /api/canva/v1/assets/d71b8b2e-2a2b-4d44-9333-e7f0b5d90301/use HTTP/1.1
Authorization: Bearer <token>
Content-Type: application/json

{
  "canvaDesignId": "DAGXYZ12345",
  "canvaDesignTitle": "Pääsiäisen messuilmoitus Instagram",
  "channel": "canva",
  "action": "inserted"
}
```

#### Request (Export / Publish from Canva or Destination)

```http
POST /api/canva/v1/assets/d71b8b2e-2a2b-4d44-9333-e7f0b5d90301/use HTTP/1.1
Authorization: Bearer <token>
Content-Type: application/json

{
  "canvaDesignId": "DAGXYZ12345",
  "canvaDesignTitle": "Pääsiäisen messuilmoitus Instagram",
  "channel": "canva",
  "action": "exported",
  "exportTarget": "piprogram"
}
```

#### Response (`200 OK`)

```json
{
  "usageId": "u891b8b2-4d44-4d44-9333-e7f0b5d90999",
  "asset": {
    "id": "d71b8b2e-2a2b-4d44-9333-e7f0b5d90301",
    "title": "Pääsiäisen ristisymboli",
    "format": "svg",
    "mimeType": "image/svg+xml",
    "width": 1200,
    "height": 1200,
    "downloadUrl": "https://s3.shared.local/valopankki/riihimaki/assets/d71b8b2e/original.svg?X-Amz-Signature=..."
  },
  "action": "inserted",
  "recordedAt": "2026-11-25T17:05:00Z"
}
```

---

### 3.6 `POST /api/canva/v1/audit/export` (Design Export Report)

**Called when a design is exported or published.**

Can be invoked by:

- The companion Canva app (`dev/canva-pieco-app`) right after export completes.
- Downstream targets (such as **PiGateway** / **PiProgram** or **Sissi Signage**) when receiving or displaying a package with a known `canvaDesignId`.

If `assetIds` is provided, the export is recorded for those specific assets. If omitted, Valopankki automatically resolves all assets previously registered as `inserted` into that `canvaDesignId` and logs corresponding `exported` audit records.

#### Request

```http
POST /api/canva/v1/audit/export HTTP/1.1
Authorization: Bearer <token>
Content-Type: application/json

{
  "canvaDesignId": "DAGXYZ12345",
  "canvaDesignTitle": "Pääsiäisen messuilmoitus Instagram",
  "channel": "canva",
  "exportTarget": "piprogram",
  "assetIds": ["d71b8b2e-2a2b-4d44-9333-e7f0b5d90301"],
  "exportedAt": "2026-11-25T17:30:00Z"
}
```

#### Response (`200 OK`)

```json
{
  "recorded": 1,
  "canvaDesignId": "DAGXYZ12345",
  "exportTarget": "piprogram",
  "recordedAt": "2026-11-25T17:30:00Z"
}
```

_(Note: `downloadUrl` is a presigned S3 URL valid for 15 minutes, accessible by the browser/Canva backend to download the full asset.)_

---

## 4. TypeScript Contract for Canva Client (`canva-pieco-app`)

The Canva application can drop these TypeScript definitions into `src/services/valopankki-api.d.mts`:

```typescript
export type ValopankkiAssetFormat = 'svg' | 'png' | 'jpeg' | 'webp';
export type ValopankkiAssetKind = 'logo' | 'symbol' | 'graphic' | 'photo' | 'badge';

export interface ValopankkiAssetSummary {
  id: string;
  title: string;
  kind: ValopankkiAssetKind;
  format: ValopankkiAssetFormat;
  mimeType: string;
  isBrandAsset: boolean;
  width: number | null;
  height: number | null;
  aspectRatio: number | null;
  tags: string[];
  dominantColors: string[];
  thumbnailUrl: string;
  useUrl: string;
  createdAt: string;
}

export interface ValopankkiBrandColor {
  name: string;
  hex: string;
  role: 'primary' | 'secondary' | 'accent' | 'background';
}

export interface ValopankkiBrandKit {
  id: string;
  parishName: string;
  parishSlug: string;
  colors: ValopankkiBrandColor[];
  fonts: Array<{ name: string; family: string; style: string }>;
  logos: Array<{
    assetId: string;
    title: string;
    format: ValopankkiAssetFormat;
    mimeType: string;
    thumbnailUrl: string;
    useUrl: string;
  }>;
}

export interface ValopankkiAssetUsageRequest {
  canvaDesignId?: string;
  canvaDesignTitle?: string;
  channel?: 'canva';
  action?: 'inserted' | 'exported';
  exportTarget?: 'piprogram' | 'sissi' | 'signage' | 'atem' | 'canva_download' | string;
}

export interface ValopankkiAssetUsageResponse {
  usageId: string;
  asset?: {
    id: string;
    title: string;
    format: ValopankkiAssetFormat;
    mimeType: string;
    width: number | null;
    height: number | null;
    downloadUrl: string;
  };
  action: 'inserted' | 'exported';
  recordedAt: string;
}

export interface ValopankkiExportAuditReport {
  canvaDesignId: string;
  canvaDesignTitle?: string;
  channel?: 'canva';
  exportTarget: string;
  assetIds?: string[];
  exportedAt?: string;
}
```

---

## 5. Canva Insertion Code Example

Inside `canva-pieco-app`, when the user clicks an asset thumbnail to add it to the active design:

```javascript
import { upload } from '@canva/asset';
import { addElementAtCursor } from '@canva/design';
import { getBearerToken } from './auth.mjs';

export async function insertValopankkiAsset(assetSummary, designMetadata) {
  const token = await getBearerToken();

  // 1. Notify Valopankki that the asset is used & obtain the high-res download URL
  const res = await fetch(assetSummary.useUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      canvaDesignId: designMetadata?.designId,
      canvaDesignTitle: designMetadata?.title,
      channel: 'canva',
    }),
  });

  if (!res.ok) throw new Error(`Failed to use asset: ${res.statusText}`);
  const { asset } = await res.json();

  // 2. Upload asset into Canva session
  const imageRef = await upload({
    type: 'image',
    mimeType: asset.mimeType,
    url: asset.downloadUrl,
    thumbnailUrl: assetSummary.thumbnailUrl,
  });

  // 3. Place on the user's canvas
  await addElementAtCursor({
    type: 'image',
    ref: imageRef,
  });
}
```

---

## 6. Error Responses

Standard JSON error format across all Canva API routes:

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "message": "Missing or invalid Tunnus Bearer token",
  "code": "AUTH_REQUIRED"
}
```

| HTTP Status        | Error Code            | Description                                                             |
| :----------------- | :-------------------- | :---------------------------------------------------------------------- |
| `401 Unauthorized` | `AUTH_REQUIRED`       | Missing, expired, or invalid Tunnus token. Trigger re-authentication.   |
| `403 Forbidden`    | `INSUFFICIENT_RIGHTS` | User does not have `valopankki-*-viewer` rights for this parish.        |
| `404 Not Found`    | `ASSET_NOT_FOUND`     | The requested asset or collection does not exist or has been withdrawn. |
| `500 Server Error` | `INTERNAL_ERROR`      | Internal error while fetching storage URLs or logging usage.            |
