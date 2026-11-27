# Valopankki — Development Roadmap

## How to Read This Roadmap

Work is organized into parallel tracks, but dependencies take precedence over parallelism. Security and foundational infrastructure must be established before feature code depends on them.

**Tracks:**

- 🏗️ Infrastructure — Server, database, storage, CI/CD
- 🔒 Identity & Rights — Tunnus OIDC compliance, group claims, PostgreSQL RLS
- 🎨 Brand Kit & Library — Brand assets, multi-format media library (SVG, PNG, photos, graphics), UI
- 📷 Upload & Processing — Multi-variant generation (`piprogram` style: thumbnail, canonical resolutions), S3 storage
- 🖼️ Canva Integration — Dedicated `/api/canva/v1/` endpoints (catalog, thumbnails, high-res assets, CORS)
- 📊 Usage & Notifications — Immutable asset usage log (`AssetUsageLog`), download tracking, notification hooks
- 📜 Rights & Consent Vault Integration — Externalized contract with `simple-gdpr-storage` (`gdpr`) for multi-asset offers/counter-offers, GDPR consents, contracts, and withdrawal webhooks (Phase 2)
- 💰 Per-Use Royalty Signals — Emit usage events to `simple-gdpr-storage` for per-use compensation accounting (Phase 3)

### Dependency order

```text
Engineering foundation (Phase 0)
        ↓
PostgreSQL + Prisma
        ↓
RLS + tenant context + Tunnus OIDC   ← HARD REQUIREMENT
        ↓
S3 storage + Multi-asset upload (SVG, PNG, photos, graphics)
        ↓
Worker + Multi-variant generation (piprogram style)
        ↓
Brand Kit & Media Library UI
        ↓
Dedicated Canva API (/api/canva/v1/) + Asset Usage Log
        ↓
      MVP (Brand Kit + Canva Library + Usage Logging)
        ↓
Crowdsourced Upload + GDPR Voice/Email Consent + Curator Review (Phase 2)
        ↓
Payments + Collections + Tax reporting (Phase 3)
```

Features may be developed in parallel after their prerequisites are complete, but no feature should bypass a security or architectural dependency.

---

## Phase 0 — Engineering Foundation

> **Goal:** Repository, tooling, local infrastructure, and development conventions are ready.

### 🏗️ Infrastructure

- [x] Initialize pnpm monorepo structure
  - `/packages/api` — Fastify backend (Node.js, ESM)
  - `/packages/web` — React frontend (Vite, ESM)
  - `/packages/shared` — Shared types, constants, utilities
  - `/packages/worker` — Background worker
- [x] Set up TypeScript, ESLint flat config, and Prettier
- [x] Set up Docker Compose for local development
  - PostgreSQL 17
  - MinIO as local S3-compatible storage
- [x] Configure Prisma
- [ ] Set up Prisma database migrations
- [x] Create initial `.env.example`
- [x] Set up CI: lint, type-check, unit tests, and build
- [x] Set up Vitest test infrastructure
- [x] Set up Playwright test infrastructure
- [x] Establish OpenAPI foundation
- [x] Create minimal Fastify API and React/Vite application shells

### 📐 Design decisions

Already decided and recorded in ADRs / `CLAUDE.md`:

- [x] API-first architecture
- [x] Fastify + React/Vite
- [x] Prisma + PostgreSQL
- [x] PostgreSQL RLS as a hard requirement (ADR 0007)
- [x] S3-compatible storage
- [x] Sharp for image processing
- [x] pg-boss for background jobs
- [x] pnpm monorepo
- [x] Brand Kit, Multi-Asset Media Library & Canva-first MVP (ADR 0018)

Remaining decisions:

- [ ] Finalize S3 bucket/prefix structure for multi-format assets
- [ ] Define Brand Kit metadata schema (logos, color codes, typography, symbols)
- [ ] Finalize Tunnus OIDC client registration parameters

**Deliverable:** Developers can clone the repo, install dependencies, start Docker Compose, run migrations/tests, and start the API and web applications.

---

## Phase 1 — Brand Kit, Media Library & Canva MVP

> **Goal:** Establish multi-tenant database with RLS and Tunnus OIDC, multi-asset storage (SVG, PNG, photos), multi-variant generation, a dedicated Canva API, an asset usage log, and a responsive media library UI.

### 1A — Database + Tenancy (BLOCKING)

- [x] Create initial MVP schema:
  - `Organization` (tenant mapping for parish/organization)
  - `User` (synced/referenced from Tunnus OIDC `sub`)
  - `OrganizationMember` (roles and local permissions)
  - `Asset` (multi-format: SVG, PNG, JPEG, WebP; dimensions, mime_type, kind, brand kit flags)
  - `AssetVariant` (thumbnails, preview, canonical resolutions, raw original)
  - `Collection` / `BrandKit` (logos, color palettes, church-year graphics, event tags)
  - `AssetUsageLog` (immutable audit trail of downloads and Canva insertions)
- [x] Add `org_id` to every organization-scoped table
- [x] Implement PostgreSQL RLS policies on all organization-scoped tables (ADR 0007)
- [x] Implement transaction-local organization/user context for RLS (`set_config('app.current_org_id', ...)`)
- [x] Ensure application DB access cannot accidentally bypass RLS
- [x] Add automated RLS isolation tests, including cross-tenant read/write attempts
- [x] Add seed script with development organization, sample brand kit, and test assets

**Gate:** Do not build organization-scoped application services on top of the database until RLS and its tests pass.

### 1B — Authentication & Rights Management (Tunnus OIDC Compliance)

- [x] OIDC client implementation connecting to self-hosted Tunnus (`tunnus.riihimaenseurakunta.fi`)
- [x] JWT / Bearer token validation and session management
- [x] Parse and evaluate Tunnus `groups` claim using syntax:
  - `[parish/<parish-slug>/]valopankki-<collection>-<rightslevel>`
  - Rights levels: `viewer` (browse previews), `user` (use assets & get all resolutions), `uploader` (upload assets), `editor` (manage brand kit), `admin` (full tenant admin)
- [x] Map `parish/<parish-slug>` prefix to active tenant `Organization`
- [x] Fastify authentication & authorization preHandler decorators (`@valopankki/auth`)
- [x] Mock OIDC auth helper for local development and CI testing

### 1C — Storage & Multi-Asset Upload Infrastructure

- [x] S3 abstraction compatible with MinIO and Hetzner / VersityGW Object Storage
- [x] Multi-format support: SVG (vector preservation), PNG (alpha transparency), JPEG, WebP
- [x] Presigned upload/download URLs with organization prefix namespacing (`/{org_id}/assets/{asset_id}/...`)
- [x] Upload API endpoint with MIME-type and size validation
- [x] Asset metadata management API (title, tags, category, brand kit association, color codes)

### 1D — Background Processing & Multi-Variant Generation (`piprogram` style)

- [x] Configure worker package execution (`packages/worker`) and in-process variant processor (`packages/api/src/variants.ts`)
- [x] Multi-variant rendering pipeline inspired by `piprogram` (`step-cache.ts`):
  - **Raw original:** Preserved verbatim (crucial for SVGs and lossless logos)
  - **Thumbnail:** 320px width for fast browsing in Web UI and Canva side panel
  - **Web preview:** 1080p / 1200px responsive preview
  - **Canonical presets:** Landscape 1920x1080, Portrait/Stories 1080x1920 (9:16), Square 1080x1080
  - **Metadata extraction:** Dimensions, aspect ratio, color palette / dominant color, format
- [x] Asynchronous processing with error reporting and fallback handling

### 1E — Dedicated Canva API (`/api/canva/v1/`)

- [x] Decoupled Fastify route module dedicated to Canva integration
- [x] Configure CORS for Canva app frame origins (`*.canva-apps.com`)
- [x] Endpoints:
  - `GET /api/canva/v1/assets`: Paginated catalog with search, tags, collection/brand-kit filters, thumbnail URLs
  - `GET /api/canva/v1/assets/:id/thumbnail`: Fast, cached thumbnail delivery for side panel browsing
  - `GET /api/canva/v1/assets/:id/use`: Serves/redirects to original high-res asset AND atomically triggers `AssetUsageLog` entry
  - `GET /api/canva/v1/collections`: List brand kits and thematic collections (church-year graphics, logos)
- [x] Verification tests simulating Canva client calls from `dev/canva-pieco-app`

### 1F — Asset Usage Logging & Notification Hooks

- [x] `AssetUsageLog` recorder:
  - Captures: `org_id`, `asset_id`, `user_id` / client identity, `channel` (`canva`, `web_download`, `cms`, `print`, `mcp`, `mcp_download_url`, `mcp_download`), `context` (Canva design ID / title), timestamp, IP/User-Agent
- [x] API endpoint for querying asset usage history and top-used assets
- [x] Audit trails for download tracking (`/api/v1/assets/:id/download-start`) and usage records

### 1G — Media Library & Brand Kit UI

- [x] Responsive React UI shell:
  - **Brand Kit View:** Parish logos (light/dark/monochrome/SVG), official color codes, fonts, church-year graphics
  - **Media Library Grid:** Filter by type (SVG, PNG, photo), collection, and search keywords
  - **Asset Detail Modal:** Preview, metadata, dimensions, download buttons for available variant sizes
  - **Upload Modal:** Drag-and-drop file upload with progress bar, type detection, title, and collection tag assignment
  - **Usage History View:** List of recent asset uses and Canva placements

### 1H — Model Context Protocol (MCP) Server & OAuth 2.0 PKCE Relay

- [x] Model Context Protocol (MCP) Streamable HTTP transport (`POST /mcp`, `HEAD /mcp`)
- [x] Rights-based MCP tool visibility & execution gating (`viewer` -> browsing previews only; `user` -> use & all downloads; `uploader` -> binary uploads; `editor` -> brand kit update; `admin`)
- [x] Download tracking lifecycle (`valopankki_get_asset_download_url` logs intent; `/api/v1/assets/:id/download-start` logs binary delivery)
- [x] OAuth 2.0 PKCE relay to Tunnus OIDC (`/oauth/authorize`, `/oauth/token`) with RFC 8414 & RFC 9728 discovery metadata
- [x] Single-container deployment: Fastify serves static web SPA at `/` with fallback routing

**Phase 1 deliverable:** End-to-end working Media Library & Brand Kit MVP. Parishes authenticate via Tunnus OIDC, upload logos/SVGs/photos with automated variant generation, browse assets in a responsive UI, access assets seamlessly from Canva via `/api/canva/v1/`, and record every asset usage.

---

## Phase 2 — Crowdsourced Photography, Curator Review & `simple-gdpr-storage` Integration

> **Goal:** Layer volunteer/contributor batch uploads, curator quality review, and zero-PII-transit integration with `dev/simple-gdpr-storage` (`deploy/gdpr`, ADR 0019) on top of the Phase 1 media library. Subject PII, voice WAVs, guardian permissions, creator offers/counter-offers, and payee profiles live exclusively in `simple-gdpr-storage`.

### 📷 Events, Batch Upload & Appearance Bounds

- [ ] Public event upload pages with QR code entry
- [ ] Frictionless batch upload flow for volunteers and photographers
- [ ] Identifiable-people toggle and human-verified normalized appearance bounding boxes (`externalSlotRef`, ADR 0005)
- [ ] Short-lived presigned preview URL generator so `simple-gdpr-storage` can render scene previews during signing without duplicating media

### 🔗 `simple-gdpr-storage` API & Webhook Client (ADR 0019)

- [ ] Batch target & appearance-slot registration client (`POST /api/v1/targets/batch`)
- [ ] Browser-direct session launcher (`POST /api/v1/sessions`) for multi-asset creator offers, GDPR consents, and paid shoot contracts
- [ ] Cached non-PII clearance fields on `Asset` (`clearance_status`, `cleared_channels`, `credit_line`, `usable_until`)
- [ ] Synchronous fail-closed pre-delivery check (`POST /api/v1/clearances/evaluate`) before high-res download and `/api/canva/v1/assets/:id/use` (ADR 0012)
- [ ] Inbound HMAC-SHA256 webhook receiver (`/api/internal/v1/gdpr-webhooks`) handling `agreement.formed`, `clearance.updated`, `permission.withdrawn`, and `permission.expired` with auditable ack receipts

### 🛡️ Curator Review Queue

- [ ] Review queue API and UI (showing cached IP & subject clearance state + link to `simple-gdpr-storage` offer/counter-offer view)
- [ ] Approve / reject media quality workflow with feedback to uploaders
- [ ] Quality tagging and metadata enrichment

**Phase 2 deliverable:** Complete crowdsourcing and curator workflow integrated with `simple-gdpr-storage` via OpenAPI + HMAC webhooks, keeping Valopankki 100% free of subject and tax PII.

---

## Phase 3 — Per-Use Licensing Signals & Collections

> **Goal:** Forward priced-asset usage events from `AssetUsageLog` to `simple-gdpr-storage` (which owns encrypted `PayeeFinancialProfile`, _käyttökorvaus_ obligations, and _Tulorekisteri_ exports per ADR 0019).

- [ ] Emit idempotent `asset.used` royalty events to `simple-gdpr-storage` when `per_use_royalty` assets are consumed
- [ ] Display mandatory `credit_line` and `usable_until` conditions from clearance assertions in Web UI, MCP, and Canva sidebar
- [ ] Priced-asset watermarked preview variants for marketplace browsing

---

## Phase 4 — Canva Templates & Advanced Operations

- [ ] Canva template registry tied to liturgical seasons (Anno API integration)
- [ ] Photo briefs / "wanted" board for parish events
- [ ] Shared collections and lightboxes
- [ ] Advanced full-text and semantic search
- [ ] Multi-parish sharing and cross-tenant marketplace (future)

---

## Engineering rule — component/file size

**Avoid monolithic source files.** Split code into small, cohesive modules and components with clear responsibilities.

This applies to backend services, frontend components, workers, tests, configuration, and utilities.

Guidelines:

- Prefer one clear responsibility per module/component.
- Extract reusable UI pieces instead of building giant page components.
- Split large services into focused domain/application modules.
- Keep route handlers thin; move business logic into testable services.
- Keep tests focused and split large test suites by behavior/domain.
- Avoid arbitrary line-count limits; split when a file has multiple distinct responsibilities.
