# ADR 0018: Brand Kit, Multi-Asset Media Library, and Canva-First MVP

- Status: Accepted
- Date: 2026-11-25
- Decision owners: Valopankki project, Parish Communications & Media Team
- Reviewers: Enterprise Architecture, Canva Integration Team, Tunnus OIDC Maintainers
- Related documents: `PLAN.md`, `TODO.md`, `docs/data_model`, ADR 0001, ADR 0007, ADR 0016
- Supersedes: Partial sequencing in `PLAN.md` v1.0 and `TODO.md` Phase 1

## Context

The initial roadmap for Valopankki was structured around a volunteer photographic upload flow, in-person GDPR voice consent, subject withdrawal tokens, photographer copyright tax withholding, and curator review queues. While these capabilities remain essential for crowd-sourced event photography, the immediate operational priority for the parish is:

1. **Brand Kit & Multi-Asset Media Library:** Parishes need a centralized, organized repository for visual identity assets—not only photos, but SVGs (logos, liturgical symbols, emblems), transparent PNGs (badges, cutouts), web graphics, and brand palettes.
2. **Active Canva Integration:** A companion Canva application (`dev/canva-pieco-app`) is currently being developed. Parish communicators and designers require an immediate API to browse parish brand assets, insert high-resolution graphics, and pull ecclesiastical imagery directly onto design canvases.
3. **Usage Logging & Notification Readiness:** Every asset insertion or download must be tracked in an append-only `AssetUsageLog` (channel, context, design ID, user, timestamp) to support future notification triggers for asset creators and brand managers.
4. **Tunnus OIDC Compliance:** Rather than rolling custom magic links or isolated user tables, Valopankki must natively integrate with the parish's self-hosted OpenID Connect provider (`tunnus.riihimaenseurakunta.fi`), inheriting centralized user identity and role assignment via OIDC group claims.

## Decision Drivers

- Deliver immediate business value to parish communications staff designing in Canva.
- Support rich media formats (SVG, PNG, JPEG, WebP) from day one.
- Decouple the Canva integration API from internal administration endpoints.
- Log every asset usage event reliably to enable downstream usage analytics and notifications.
- Leverage the existing, hardened Tunnus OIDC infrastructure for authentication and authorization.
- Provide fast, pre-generated multi-variant resolutions inspired by proven patterns in `piprogram`.

## Decision

### 1. MVP Pivot to Brand Kit & Media Library

Phase 1 is officially re-scoped to deliver:

- Multi-asset storage and metadata management (SVG, PNG, JPEG, WebP).
- Brand kit organization: color schemes, typography guides, logos, liturgical symbols, and seasonal graphic collections.
- Responsive Web UI for browsing, searching, filtering, uploading, and managing assets.
- Deferred to Phase 2: Subject voice consent capture, public withdrawal tokens, photographer tax card/payout workflows, and external crowdsourcing event portals.

### 2. Multi-Variant Asset Generation

Adopt a multi-variant rendering pipeline inspired by `piprogram` (`step-cache.ts`):

- **Raw Master:** Preserved bit-for-bit in S3 (especially vector SVGs).
- **Thumbnail:** 320px width for fast grid loading in both the Web UI and Canva side panel.
- **Web Preview:** 1080p / 1200px responsive preview.
- **Canonical Presets:** Standard social/broadcast dimensions (landscape 1920x1080, portrait/stories 1080x1920 / 9:16, square 1080x1080).
- Handled asynchronously via Sharp in the worker package (`packages/worker`).

### 3. Dedicated Canva API (`/api/canva/v1/`)

To maintain strict architectural separation between internal system management and the Canva iframe/app integration:

- Dedicated Fastify route plugin registered under `/api/canva/v1/`.
- Permissive CORS configured specifically for Canva origins (`*.canva-apps.com`).
- Primary endpoints:
  - `GET /api/canva/v1/assets`: Paginated catalog with search, tags, collection filters, dimensions, and low-res thumbnail URLs.
  - `GET /api/canva/v1/assets/:id/thumbnail`: Fast cached thumbnail delivery for sidebar preview.
  - `GET /api/canva/v1/assets/:id/use`: Serves or securely redirects to the original high-resolution asset AND atomically writes an asset usage record.
  - `GET /api/canva/v1/collections`: Lists available brand kits, collections, and church-year graphics.

### 4. Asset Usage Log and Notification Pipeline

Every asset insertion or download must generate an immutable entry in `AssetUsageLog`:

- `id`, `org_id`, `asset_id`, `user_id` (or Canva client identifier), `channel` (`canva`, `web_download`, `cms`, `print`), `context` (Canva design ID, design title, or document context), `timestamp`, and client metadata.
- Emits an internal domain event `asset.used` so downstream listeners can trigger notifications to brand managers or uploaders when their assets are used.

### 5. Tunnus OIDC Compliance & Group-Based Rights

Authentication uses standard OpenID Connect (Authorization Code flow + PKCE / Bearer tokens) against Tunnus.
Rights are derived from the Tunnus `groups` claim using the hierarchical syntax:

```text
[parish/<parish-slug>/]valopankki-<collection>-<rightslevel>
```

Examples:

- `parish/riihimaki/valopankki-brand-viewer`: Read and use Riihimäki brand kit assets in Canva and Web UI.
- `parish/riihimaki/valopankki-brand-editor`: Create, upload, and update brand kit logos, colors, and symbols.
- `parish/riihimaki/valopankki-general-uploader`: Upload photos and graphics to general parish collections.
- `parish/riihimaki/valopankki-admin`: Full tenant administration (manage members, collections, audit logs).

The `parish/<parish-slug>` prefix automatically establishes the active tenant organization context, satisfying PostgreSQL Row-Level Security (RLS) constraints defined in ADR 0007.

## Consequences

- **Positive:** Immediately unlocks the Canva integration and establishes an operational brand kit for parish communications.
- **Positive:** Reuses established OIDC infrastructure (Tunnus) and proven image variant generation patterns (`piprogram`).
- **Positive:** Guarantees comprehensive usage auditing from the very first asset consumed in Canva.
- **Negative:** Volunteer photo crowdsourcing and voice consent flows are pushed to Phase 2.
