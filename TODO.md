# Valopankki — Development Roadmap

## How to Read This Roadmap

Work is organized into parallel tracks, but dependencies take precedence over parallelism. Security and foundational infrastructure must be established before feature code depends on them.

**Tracks:**
- 🏗️ Infrastructure — Server, database, storage, auth, CI/CD
- 📷 Upload — Upload flows, image processing, events
- 🔒 Consent — GDPR consent module
- 🖼️ Library — Image browser, search, collections, downloads
- 👤 Dashboard — Uploader views, notifications
- 💰 Payments — Copyright compensation, tax, reporting
- 🎨 Canva — Plugin, templates, church year integration
- 🛡️ Admin — Admin tools, audit, system management

### Dependency order

```text
Engineering foundation
        ↓
PostgreSQL + Prisma
        ↓
RLS + transaction org context   ← HARD REQUIREMENT
        ↓
Auth + organizations + roles
        ↓
S3 + upload API
        ↓
Worker + image processing
        ↓
Consent + withdrawal
        ↓
Curator review
        ↓
       MVP
        ↓
Library + Events + Dashboard
        ↓
Collections + Payments + Admin
        ↓
Canva + Templates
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
  - PostgreSQL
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
- [x] PostgreSQL RLS as a hard requirement
- [x] S3-compatible storage
- [x] Sharp for image processing
- [x] pg-boss for background jobs
- [x] pnpm monorepo

Remaining decisions:

- [ ] Finalize path-based vs subdomain organization URLs
- [ ] Decide email service/provider
- [ ] Finalize S3 bucket/prefix structure
- [ ] Design initial REST API endpoint structure
- [ ] Create basic UI wireframes for key flows

**Deliverable:** Developers can clone the repo, install dependencies, start Docker Compose, run migrations/tests, and start the API and web applications.

---

## Phase 1 — Secure Foundation + First MVP

> **Goal:** Establish tenant isolation and identity first, then implement the complete upload → consent → review flow.

### 1A — Database + tenancy (BLOCKING)

- [ ] Create initial MVP schema:
  - Organization
  - OrganizationMember
  - User
  - Image
  - ConsentRecord
  - ConsentTextVersion
  - Event
- [ ] Add `org_id` to every organization-scoped table
- [ ] Implement PostgreSQL RLS policies on all organization-scoped tables
- [ ] Implement transaction-local organization/user context for RLS
- [ ] Ensure application DB access cannot accidentally bypass RLS
- [ ] Add automated RLS isolation tests, including cross-tenant read/write attempts
- [ ] Add seed script with development organization and users

**Gate:** Do not build organization-scoped application services on top of the database until RLS and its tests pass.

### 1B — Authentication + authorization

- [ ] Magic-link authentication
- [ ] Secure HTTP-only browser sessions
- [ ] Session identity: user + active organization
- [ ] Organization membership and switching
- [ ] Role-based authorization per organization
- [ ] Organization management endpoints
- [ ] Invite flow
- [ ] Optional anonymous upload session design for later event uploads

### 1C — Storage + upload infrastructure

- [ ] S3 abstraction compatible with MinIO and Hetzner Object Storage
- [ ] Presigned upload/download URLs
- [ ] Object deletion
- [ ] Organization prefix namespacing
- [ ] Upload API
- [ ] Image metadata API

### 1D — Background processing

- [ ] Configure pg-boss
- [ ] Separate worker application
- [ ] Upload processing job lifecycle
- [ ] Sharp pipeline:
  - EXIF parsing
  - GPS stripping
  - resolution/DPI detection
  - thumbnails
  - watermarked preview
  - dominant colors
  - blur/quality analysis
- [ ] Retry/failure handling

### 1E — Consent

Backend/data first:

- [ ] Consent schema and versioning
- [ ] Consent API
- [ ] Public consent tokens
- [ ] Email consent flow
- [ ] Voice consent flow
- [ ] Consent withdrawal
- [ ] Expiry/reminder handling
- [ ] Secure S3 storage and access logging for recordings

Then UI:

- [ ] Mobile consent wizard
- [ ] Voice recorder
- [ ] Email consent UI
- [ ] Withdrawal UI

> Note: browser MediaRecorder commonly produces WebM/Opus rather than WAV. Either capture PCM directly or transcode server-side if WAV is a firm storage requirement.

### 1F — Upload UI

- [ ] Mobile camera/file picker
- [ ] Multi-file upload with progress
- [ ] Metadata form
- [ ] Identifiable-people toggle
- [ ] Pricing settings
- [ ] Batch defaults
- [ ] Draft saving
- [ ] Upload confirmation

### 1G — Curator review

- [ ] Review queue API
- [ ] Review queue UI
- [ ] Approve/reject workflow
- [ ] Rejection reason
- [ ] Curator tagging
- [ ] Notification/email on rejection

**Phase 1 deliverable:** End-to-end MVP: upload → processing → consent → curator review → published image, with working withdrawal. All tenant data is protected by RLS.

---

## Phase 2 — Discovery + Events + Uploader Dashboard

### 📷 Events & QR

- [ ] Event API
- [ ] Event creation UI
- [ ] QR code generation
- [ ] Public event upload page
- [ ] Anonymous contributor handling
- [ ] Event context tagging
- [ ] Batch upload UX improvements

### 🖼️ Library

- [ ] Paginated/filtered library API
- [ ] Library grid
- [ ] Search and filters
- [ ] Image detail view
- [ ] Download presets
- [ ] Server-side Sharp transformations
- [ ] Usage logging
- [ ] Freshness helpers

### 👤 Uploader Dashboard

- [ ] My Contributions
- [ ] Photographer Portfolio
- [ ] Usage counts
- [ ] Earnings summary placeholder
- [ ] Notification system

**Phase 2 deliverable:** Consumers can discover/download published images; events provide frictionless volunteer upload; uploaders can see their contributions.

---

## Phase 3 — Operations

### 🖼️ Advanced Library

- [ ] Collections/lightboxes
- [ ] Shared collections
- [ ] Curated collections
- [ ] Photo briefs / Wanted board

### 💰 Payments

- [ ] Separate PhotographerFinancialProfile for sensitive financial data
- [ ] Encrypted sensitive fields
- [ ] Tax information handling
- [ ] Usage aggregation
- [ ] Payment calculation
- [ ] Minimum threshold / year-end payout
- [ ] Payment admin UI
- [ ] Photographer payment view
- [ ] Accounting and Incomes Register exports
- [ ] Annual summaries

### 🛡️ Admin

- [ ] Organization settings
- [ ] Member management
- [ ] Roles/permissions administration
- [ ] Audit log UI
- [ ] System administration tools

**Phase 3 deliverable:** Operationally usable system with collections, compensation, administration, and auditability.

---

## Phase 4 — Canva + Templates

### 🎨 Canva

- [ ] Stable library API contract
- [ ] Canva content connector
- [ ] Authentication/integration flow
- [ ] Asset search
- [ ] Asset selection/export

### 🎨 Templates

- [ ] Church-year templates
- [ ] Social media templates
- [ ] Template management

**Phase 4 deliverable:** Valopankki assets can be used directly in Canva and church-specific templates are available.

---

## Phase 5 — Production Hardening

- [ ] Performance optimization
- [ ] CDN strategy
- [ ] PostgreSQL optimization
- [ ] S3 lifecycle/storage optimization
- [ ] WCAG accessibility review
- [ ] Finnish / Swedish / English localization
- [ ] Onboarding
- [ ] Consent renewal workflows
- [ ] Similar-image search
- [ ] Analytics
- [ ] Automated backups
- [ ] Disaster recovery testing
- [ ] Security review / penetration testing

---

## Future / Post-MVP

- [ ] Cross-organization marketplace
- [ ] Diocese-level access
- [ ] Video support
- [ ] AI tagging and semantic search
- [ ] Public gallery
- [ ] Third-party API expansion
- [ ] Microsoft SSO
- [ ] Native mobile application
- [ ] Billing infrastructure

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
- Avoid arbitrary line-count limits; split when a file has multiple distinct responsibilities or becomes difficult to navigate/review.
- This is also important for repository tooling and GitHub-based development, where large monolithic files are harder to inspect and modify reliably.

This is an architectural development constraint, not merely a style preference.
