# Valopankki MCP Integration Plan

> **Architectural Specification & Implementation Blueprint**  
> Bringing `imagehost-mcp` capabilities into Valopankki as an enterprise multi-tenant Media Library & Brand Kit Model Context Protocol server.

---

## 1. Executive Summary & System Comparison

`imagehost-mcp` provides a lightweight, single-user mobile photo capture and AI agent MCP server with 1-hour presigned S3 URLs, soft deletions, and Streamable HTTP transport.

Valopankki expands this paradigm into an **enterprise multi-tenant parish media library, brand kit distributor, and Canva/AI asset broker**:

| Feature / Dimension | `imagehost-mcp` | `Valopankki MCP` (Target) |
| :--- | :--- | :--- |
| **Multi-Tenancy** | Single-user boundary (`userId`) | PostgreSQL RLS by Organization (`orgId` / Parish slug) |
| **Authentication** | Tunnus OIDC + local OAuth 2.0 PKCE | Tunnus OIDC Bearer tokens with claim hierarchy (`parish/<slug>/valopankki-<collection>-<rightslevel>`) |
| **Asset Types** | Photos / JPEGs / WebP | Vector graphics (SVG masters), PNGs with alpha, photos, brand logos, color palettes, typography |
| **Variants** | `thumbnail` (320px), `preview` (1280px), `original` | `thumb_320`, `preview_1080p`, `landscape_16_9`, `portrait_9_16`, `square_1_1`, `original`, vector master |
| **Asset Usage Tracking** | None (read-only audit log) | **First-class `AssetUsageLog`** recording AI insertions, Canva export notifications, purpose, and platform |
| **Brand Identity** | Not supported | **First-class `BrandKit`** resources/tools (primary/accent colors, font families, official logos, brand guidelines) |
| **Transport** | Streamable HTTP (`POST /mcp`) | Streamable HTTP (`POST /mcp`) + optional `stdio` transport for local CLI agent integration |

---

## 2. Architectural Blueprint

```
                       ┌──────────────────────────────────────────────┐
                       │               Tunnus OIDC                    │
                       │   (Identity, Parish Claims & Group Scopes)   │
                       └──────────────────────┬───────────────────────┘
                                              │ Bearer Token
                                              ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Valopankki Fastify Server                                                              │
│                                                                                        │
│   ┌───────────────────────────┐           ┌────────────────────────────────────────┐   │
│   │   REST & Canva APIs       │           │   Streamable HTTP MCP Server (/mcp)   │   │
│   │   - /api/v1/assets        │           │   - RFC 8414 / RFC 9728 Discovery      │   │
│   │   - /api/v1/brand-kit     │           │   - Resources: valopankki://...        │   │
│   │   - /api/canva/v1/        │           │   - Tools: valopankki_*                │   │
│   └─────────────┬─────────────┘           └───────────────────┬────────────────────┘   │
│                 │                                             │                        │
│                 └───────────────────────┬─────────────────────┘                        │
│                                         ▼                                              │
│                   ┌────────────────────────────────────────┐                           │
│                   │   Tenant Context & Auth Middleware     │                           │
│                   │   - Token validation via jose (RS256)  │                           │
│                   │   - Group parser: valopankki-*         │                           │
│                   │   - Postgres RLS: withTenant(orgId, fn)│                           │
│                   └─────────────────────┬──────────────────┘                           │
└─────────────────────────────────────────┼──────────────────────────────────────────────┘
                                          │
                   ┌──────────────────────┴──────────────────────┐
                   │                                             │
                   ▼                                             ▼
     ┌───────────────────────────┐                 ┌───────────────────────────┐
     │  PostgreSQL 16 + RLS      │                 │  S3 / VersityGW Storage   │
     │  - BrandKit               │                 │  - 1-Hour Presigned URLs  │
     │  - Collection & Asset     │                 │  - Multi-variant sharp    │
     │  - AssetUsageLog          │                 │    pipeline results       │
     └───────────────────────────┘                 └───────────────────────────┘
```

---

## 3. Security, Multi-Tenancy & Authorization Model

### 3.1 Group Claim Mapping
Tokens issued by Tunnus contain group claims formatted according to church infrastructure standards:
`[parish/<parish-slug>/]valopankki-<collection>-<rightslevel>`

The MCP middleware resolves:
1. **Parish Organization**: Matches `<parish-slug>` against `Organization.slug` to obtain `orgId`.
2. **Access Hierarchy**:
   - `admin`: Full management, brand kit mutations, asset purge, user rights.
   - `editor`: Upload, tag editing, metadata changes, collections creation.
   - `uploader`: Asset upload, variant generation, read assets.
   - `viewer`: Read brand kit, search assets, request presigned download URLs, record usage.

### 3.2 Row-Level Security (RLS)
All MCP tool executions run within the tenant isolation wrapper:
```typescript
await withTenant(userOrgId, async (tx) => {
  // Query executed with session variable app.current_org_id strictly bound
  return tx.asset.findMany({ ... });
});
```
This guarantees that an AI agent authenticated for Parish A can never observe or query assets, collections, or brand kits belonging to Parish B.

---

## 4. MCP Protocol & Binary Transport Strategy

Consistent with the architecture proven in `imagehost-mcp`:
- **Zero Binary Over JSON-RPC**: High-resolution graphics (PNGs, photos) and heavy vector files are never streamed directly through the MCP wire.
- **1-Hour Presigned URLs**: MCP tools return presigned S3 GET URLs (`getPresignedDownloadUrl(key, 3600)`). The client agent passes the URL to its downstream workflow (e.g. Canva, image compositors, or local rendering).
- **Transport Endpoints**:
  - `POST /mcp`: Streamable HTTP endpoint for AI tool calls.
  - `HEAD /mcp`: Ping/healthcheck.
  - `GET /.well-known/oauth-protected-resource/mcp`: RFC 9728 discovery endpoint.

---

## 5. Valopankki MCP Resources

Exposes URI-addressable contextual state to LLMs:

| Resource URI | Description |
| :--- | :--- |
| `valopankki://brand-kit` | Current parish brand kit: primary/accent color hex codes, font families, guidelines, and key logo asset summaries. |
| `valopankki://collections` | List of accessible collections with asset counts and permission levels. |
| `valopankki://collections/{slug}/assets` | Paginated summary of assets within a specific collection. |
| `valopankki://assets/{asset_id}/metadata` | Comprehensive asset metadata: title, description, tags, format, dimensions, dominant color, and available variants. |

---

## 6. Valopankki MCP Tools Specification

### Tool 1: `valopankki_search_assets`
Search assets across the parish media library with semantic/keyword filtering.
- **Input Schema:**
  - `query` (optional string): Keyword match against title, description, and tags.
  - `collection_slug` (optional string): Limit search to a specific collection.
  - `file_type` (optional enum: `svg`, `png`, `photo`, `graphic`, `all`): Filter by media category.
  - `tags` (optional string[]): Match any of the specified tags.
  - `limit` (optional integer, 1–100, default 20): Results per page.
- **Returns:** List of asset summaries with thumbnail URLs and variant keys.

### Tool 2: `valopankki_get_brand_kit`
Retrieve official parish branding guidelines, colors, fonts, and primary logos.
- **Input Schema:** None (scoped to caller's tenant org).
- **Returns:**
  - `colors`: Array of `{ name, hex, role }` (e.g. `#0D2C54` Primary Church Blue).
  - `typography`: `{ primaryFont, headingFont }`.
  - `logos`: Array of logo assets with download links.
  - `guidelines`: Text guidelines on church visual identity.

### Tool 3: `valopankki_get_asset_download_url`
Issue a 1-hour presigned S3 download URL for a specific asset variant.
- **Input Schema:**
  - `asset_id` (string UUID): Canonical asset ID.
  - `variant` (enum: `original`, `thumb_320`, `preview_1080p`, `landscape_16_9`, `portrait_9_16`, `square_1_1`): Target size/ratio (default `preview_1080p`).
- **Returns:** `{ url, expiresInSeconds: 3600, format, width, height }`.

### Tool 4: `valopankki_use_asset` *(Audited AI Insertion)*
Requests the high-resolution asset for an AI workflow and logs usage into `AssetUsageLog`.
- **Input Schema:**
  - `asset_id` (string UUID): Asset being used.
  - `variant` (enum, default `original`): Variant needed.
  - `agent_name` (string): Name or identifier of the AI agent / tool invoking the action.
  - `purpose` (string): Context/task description (e.g. *"Generating Sunday service bulletin header in Canva"*).
  - `target_platform` (optional string, e.g. `"Canva"`, `"Instagram"`, `"Print"`).
- **Returns:** `{ downloadUrl, usageLogId, assetTitle, trackedAt }`.

### Tool 5: `valopankki_upload_asset`
Allows generative AI agents or automation pipelines to upload newly created graphics/photos directly to the media library.
- **Input Schema:**
  - `title` (string): Asset title.
  - `description` (optional string): Description or prompt used to generate the asset.
  - `collection_slug` (string): Destination collection.
  - `file_type` (enum: `svg`, `png`, `photo`, `graphic`).
  - `content_base64` (string): Base64-encoded asset file payload.
  - `filename` (string): E.g. `"youth-night-banner.png"`.
  - `tags` (optional string[]): Descriptive tags.
- **Behavior:** Saves master file to S3, runs Sharp multi-variant generation worker, upserts DB record under RLS, and emits usage/change notification.

### Tool 6: `valopankki_tag_asset`
Update tags and descriptive metadata on an asset.
- **Input Schema:**
  - `asset_id` (string UUID)
  - `add_tags` (optional string[])
  - `remove_tags` (optional string[])
  - `description` (optional string)

### Tool 7: `valopankki_list_recent_usage`
Audit asset utilization across agents and platforms.
- **Input Schema:**
  - `asset_id` (optional string UUID): Filter by asset.
  - `limit` (optional integer, default 20).
- **Returns:** Array of usage logs with timestamps, agents, purposes, and platforms.

---

## 7. Implementation Plan & Package Integration

### Phase 1: Core MCP Module in `packages/api`
1. Install `@modelcontextprotocol/sdk` into `packages/api`.
2. Create `packages/api/src/mcp/`:
   - `server.ts`: Factory `createValopankkiMcpServer()` defining resources and tools.
   - `http.ts`: Fastify route mounting `/mcp` with Streamable HTTP transport and Tunnus token validation.
   - `auth.ts`: Middleware extracting tenant org and claims from Tunnus Bearer token.
3. Wire `/mcp` into `packages/api/src/app.ts`.

### Phase 2: Standalone CLI Runner (`packages/mcp`)
1. Create a lightweight CLI runner `packages/mcp/bin/valopankki-mcp.ts` supporting `stdio` transport.
2. Allows developers and AI IDEs (Antigravity, Claude Code, Cursor) to run:
   ```json
   {
     "mcpServers": {
       "valopankki": {
         "command": "node",
         "args": ["packages/mcp/dist/index.js"],
         "env": {
           "VALOPANKKI_API_URL": "http://localhost:3000",
           "TUNNUS_TOKEN": "..."
         }
       }
     }
   }
   ```

### Phase 3: Outbox & Notifications
1. Implement SSE updates on `valopankki://brand-kit` and `valopankki://collections/{slug}/assets` whenever assets are added, edited, or deleted.
2. Hook notification events into the church media workflow.
