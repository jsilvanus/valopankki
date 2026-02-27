# Valopankki — Development Roadmap

## How to Read This Roadmap

Work is organized into **parallel tracks** that can be developed simultaneously by different developers or in interleaved sessions. Each phase has a clear deliverable and dependencies are marked explicitly.

**Tracks:**
- 🏗️ **Infrastructure** — Server, database, storage, auth, CI/CD
- 📷 **Upload** — Upload flows, image processing, events
- 🔒 **Consent** — GDPR consent module
- 🖼️ **Library** — Image browser, search, collections, downloads
- 👤 **Dashboard** — Uploader views, notifications
- 💰 **Payments** — Copyright compensation, tax, reporting
- 🎨 **Canva** — Plugin, templates, church year integration
- 🛡️ **Admin** — Admin tools, audit, system management

```
Phase 1 ──────────────────────────────────────────────
  🏗️ Infrastructure ─────┐
  📷 Upload (basic) ──────┤── can start in parallel once DB schema exists
  🔒 Consent module ──────┘

Phase 2 ──────────────────────────────────────────────
  📷 Events & QR ─────────┐
  🖼️ Library (basic) ─────┤── can start once images are being uploaded
  👤 Uploader dashboard ──┘

Phase 3 ──────────────────────────────────────────────
  🖼️ Library (advanced) ──┐
  💰 Payments ─────────────┤── independent tracks
  🛡️ Admin dashboard ─────┘

Phase 4 ──────────────────────────────────────────────
  🎨 Canva plugin ────────┐
  🎨 Templates ───────────┘── depends on library API being stable
```

---

## Phase 0 — Project Setup

> **Goal:** Repository, tooling, and design decisions in place.

### 🏗️ Infrastructure

- [ ] Initialize monorepo structure
  - `/packages/api` — Fastify backend (Node.js, ESM)
  - `/packages/web` — React frontend (Vite, ESM)
  - `/packages/shared` — Shared types, constants, utilities
- [ ] Set up linting (ESLint flat config), formatting (Prettier), TypeScript
- [ ] Set up Docker Compose for local development (PostgreSQL, MinIO as S3 mock)
- [ ] Choose and configure ORM / query builder (e.g., Drizzle, Kysely, or Knex — ESM-compatible)
- [ ] Set up database migration tooling
- [ ] Create initial `.env.example` with all required config vars
- [ ] Set up CI pipeline (GitHub Actions or similar): lint, type-check, test

### 📐 Design Decisions

- [ ] Finalize domain strategy (subdomains vs path-based multi-tenancy)
- [ ] Decide on auth library/approach (e.g., custom magic link + passport.js, or Auth.js)
- [ ] Decide on email service provider
- [ ] Design multi-tenant data isolation strategy:
  - Application-level: org_id middleware injection on every request
  - Database-level: PostgreSQL Row-Level Security (RLS) policies
  - S3-level: `/{org_id}/originals/...` prefix namespacing
- [ ] Decide on S3 bucket structure:
  ```
  /{org_id}/originals/{image_id}/{filename}
  /{org_id}/thumbnails/{image_id}/{size}.webp
  /{org_id}/watermarked/{image_id}/{filename}
  /{org_id}/consent-audio/{consent_id}.wav
  /{org_id}/exports/{image_id}/{preset}.jpg
  /{org_id}/qr-codes/{event_id}.png
  ```
- [ ] Design the REST API structure (OpenAPI spec or at least endpoint list)
- [ ] Create basic UI wireframes / Figma for key flows:
  - Mobile upload flow
  - Consent wizard
  - Library grid
  - Image detail view
  - Organization switcher (for multi-org users)

**Deliverable:** Developers can clone the repo, run `docker compose up`, and start coding.

---

## Phase 1 — Foundation: Upload + Consent + Core Backend

> **Goal:** A photographer can upload photos, handle consent, and a curator can review them. This is the legal foundation everything else builds on.

### 🏗️ Infrastructure (Track A)

- [ ] **Database schema** — Create initial migration with all core tables:
  - Organization
  - OrganizationMember
  - User
  - Event (with org_id)
  - Image (with org_id)
  - ConsentRecord
  - ConsentTextVersion (with org_id)
  - Brief (table only, no UI yet, with org_id)
  - Collection (table only, no UI yet, with org_id)
  - UsageLog (table only, no UI yet, with org_id)
  - Payment (table only, no UI yet, with org_id)
  - Notification (with org_id)
  - Template (table only, no UI yet, with org_id)
- [ ] **Row-Level Security (RLS)** — PostgreSQL policies on all org-scoped tables
- [ ] **Multi-tenant middleware** — Fastify plugin that:
  - Extracts current org_id from session/JWT
  - Injects org_id into request context
  - Rejects requests without valid org context (except super-admin routes)
- [ ] **Organization management (super-admin)**:
  - `POST /api/orgs` — create organization
  - `GET /api/orgs` — list organizations (super-admin only)
  - `PATCH /api/orgs/:id` — update org settings
  - Seed script to create first organization for development
- [ ] **S3 integration** — Utility module for Hetzner S3:
  - Upload (presigned URLs or server-side)
  - Download / signed URL generation
  - Delete
  - Bucket/prefix management
- [ ] **Auth system**:
  - Magic link flow: request → email → verify → JWT session
  - Session includes: user_id + active org_id
  - Organization switcher: user can switch between their orgs
  - Role-based middleware (`requireRole('curator')` — checks role in current org)
  - Optional: anonymous upload sessions (for event links, no account)
  - Invite flow: admin invites user to org → magic link → user joins org with assigned role
- [ ] **Email service integration**:
  - Transactional email sending (consent forms, magic links)
  - Email templates (plain text + HTML)
  - Queue or retry logic for delivery failures

### 📷 Upload (Track B — starts once DB schema migration runs)

- [ ] **Upload API endpoints**:
  - `POST /api/images/upload` — presigned URL or multipart upload
  - `PATCH /api/images/:id` — update metadata
  - `GET /api/images/mine` — list own uploads
  - `DELETE /api/images/:id` — withdraw an image
- [ ] **Image processing pipeline** (Sharp):
  - On upload trigger: EXIF parse, GPS strip, resolution/DPI detect
  - Thumbnail generation: 200px (grid), 600px (detail), 1200px (lightbox)
  - Dominant color extraction (top 5 hex codes)
  - Blur detection score
  - Quality badge assignment logic
  - Watermarked preview generation (for priced images)
- [ ] **Basic upload UI (React)**:
  - Drag-and-drop / file picker (mobile camera roll support)
  - Multi-file selection with progress indicators
  - Per-image metadata form: title, description, tags (all optional)
  - "Are there identifiable people?" toggle
  - Pricing section (collapsed by default): price, allowed channels
  - Batch defaults: apply same settings to all selected images
  - Draft saving
- [ ] **Upload confirmation screen**: "Thank you! X photos received."

### 🔒 Consent (Track C — starts once Upload track has the people toggle)

- [ ] **Consent wizard UI (React)**:
  - Step-by-step flow (not a single form)
  - Step 1: "Who is this person?" — name input
  - Step 2: "Here with you?" — Yes/No choice
  - Step 3a (voice): consent text display + audio recorder
  - Step 3b (email): email input + send button
  - Step 4: "Anyone else?" — add another / done
  - Mobile-optimized, large touch targets
- [ ] **Voice recording**:
  - MediaRecorder API integration
  - Record as WAV (PCM)
  - Upload to S3 under `/consent-audio/`
  - Playback in curator/admin views
- [ ] **Consent API endpoints**:
  - `POST /api/consent` — create consent record
  - `POST /api/consent/:id/voice` — upload voice recording
  - `GET /api/consent/form/:token` — public consent form page
  - `POST /api/consent/form/:token` — submit email consent
  - `GET /api/consent/withdraw/:token` — withdrawal page
  - `POST /api/consent/withdraw/:token` — execute withdrawal
- [ ] **Consent email**:
  - HTML email template with consent text in plain Finnish
  - Consent form web page (public, no login required)
  - Confirmation page after consent given
  - Reminder email (3 days after initial send)
  - 14-day timeout logic: notify uploader, image stays draft
- [ ] **Consent text management**:
  - Store consent text versions in DB
  - Admin can create new versions
  - Each consent record references the version used
- [ ] **Withdrawal flow**:
  - Public withdrawal page (no login required)
  - Confirmation step ("Are you sure?")
  - On withdrawal: update ConsentRecord, flag Image, notify curator + uploader
  - Image removed from library immediately

### 🛡️ Curator (basic — end of Phase 1)

- [ ] **Review queue UI**:
  - Grid of images with status=review
  - Per-image: thumbnail, uploader name, consent status, metadata
  - Approve / Reject buttons (reject requires reason text)
  - Approve → status=published
  - Reject → status=draft, reason emailed to uploader
- [ ] **Curator API endpoints**:
  - `GET /api/curator/queue` — images ready for review
  - `POST /api/curator/review/:id` — approve/reject
  - `PATCH /api/images/:id/tags` — add/edit tags (curator)

**Phase 1 deliverable:** End-to-end flow works: upload photos → handle consent → curator reviews → image published. Consent withdrawal works. All data stored in PostgreSQL + S3.

---

## Phase 2 — Discovery: Library + Events + Uploader Dashboard

> **Goal:** Consumers can find and download images. Events enable frictionless volunteer uploads. Uploaders can see their contributions.

### 📷 Events & QR (Track A)

- [ ] **Event API**:
  - `POST /api/events` — create event (curator/admin)
  - `GET /api/events` — list events
  - `GET /api/events/:token/upload` — public event upload page
- [ ] **Event creation UI** (curator):
  - Name, date, location, description
  - Generate upload link + QR code (use `qrcode` npm package)
  - Copy link / download QR as PNG
  - Display QR on screen (for digital signage)
- [ ] **Event upload page** (public, no login):
  - Mobile-optimized
  - Enter name + email (stored as anonymous contributor)
  - Select photos → batch upload
  - Pre-filled event context (name, date, location auto-tagged)
  - Plain-language sharing statement (not a legal form)
  - If people identifiable → consent wizard
  - Thank-you screen
- [ ] **Batch upload UX improvements**:
  - "All from same event" toggle with shared defaults
  - Per-image people toggle
  - Progress bar for multi-file uploads

### 🖼️ Library (Track B — starts once there are published images)

- [ ] **Library API**:
  - `GET /api/library` — paginated, filtered image listing
  - `GET /api/library/:id` — full image detail
  - `GET /api/library/:id/download/:preset` — download with format preset
  - `GET /api/library/colors` — available color palettes for filter
  - `GET /api/library/tags` — available tags for filter
- [ ] **Library grid UI**:
  - Responsive thumbnail grid (masonry or uniform)
  - Lazy loading with intersection observer
  - Thumbnail overlays: channel icons, price badge, quality badge
  - Watermarked preview for priced images
- [ ] **Filter panel**:
  - Channel checkboxes (social, web, print)
  - Price toggle (free / paid / max budget slider)
  - Color palette picker (click hex → filter)
  - Orientation buttons (landscape, portrait, square, all)
  - Date range picker
  - Event dropdown
  - Tag multi-select
  - Text search input
- [ ] **Image detail view**:
  - Large image preview
  - Crop ratio overlay tool (non-destructive visual guide)
  - Metadata panel (resolution, DPI, file size, colors)
  - Channel/price/credit info
  - Download button with preset dropdown
- [ ] **Download with platform presets**:
  - Server-side processing (Sharp): resize, crop, format convert
  - Presets: original, print, web, Instagram post, Instagram story, Facebook post, Facebook cover
  - Smart crop (center or content-aware)
  - Usage log creation on download
- [ ] **Freshness helpers**:
  - "Not yet used" filter
  - "New arrivals" sort
  - "Recently used by me" section

### 👤 Uploader Dashboard (Track C — parallel with library)

- [ ] **Volunteer "My Contributions" view**:
  - Photo grid of own uploads
  - Usage count per image ("Used 3 times")
  - Total contribution count + thank-you message
  - Consent status indicators
  - Edit / withdraw actions
  - Magic link access (no password)
- [ ] **Photographer "My Portfolio" view**:
  - Everything from volunteer view, plus:
  - Earnings summary widget (total, pending, last payment)
  - Per-image revenue breakdown
  - Most viewed / most used analytics (simple counts)
  - Price editing (per-image or bulk)
  - Credit name editing
- [ ] **Notification system (basic)**:
  - Database-backed notifications (Notification table)
  - Email dispatch for: usage notifications, consent reminders
  - In-app notification indicator (bell icon + count)
  - Notification preferences in user settings

**Phase 2 deliverable:** Consumers can browse, filter, and download images with platform presets. Events enable QR-code-based volunteer uploads. Uploaders can track their contributions.

---

## Phase 3 — Operations: Payments + Collections + Admin

> **Goal:** Financial operations work. Collections enable campaign workflows. Admin has full oversight.

### 🖼️ Library Advanced (Track A)

- [ ] **Lightboxes / Collections UI**:
  - Create named collection
  - Add/remove images from collection (from grid or detail view)
  - "My Collections" sidebar
  - Share collection via link
  - View shared collection (read-only)
- [ ] **Curated collections** (curator):
  - Create curated collection with season/theme tag
  - Featured collections on library homepage
- [ ] **Photo briefs / "Wanted" board**:
  - Curator creates briefs: title, description, style notes, suggested price
  - Brief listing visible to photographers
  - Upload tagged to a brief
  - Brief status: active / closed
  - Filter library by brief

### 💰 Payments (Track B)

- [ ] **Photographer financial registration**:
  - Registration form: full name, henkilötunnus, IBAN, tax card rate
  - Encrypted storage for sensitive fields
  - Explanation text about tax obligations (plain Finnish)
  - Edit financial info page
- [ ] **Payment calculation**:
  - Aggregate usage logs per photographer per period
  - Calculate gross, tax withheld, net amounts
  - Minimum threshold check (€50 default)
  - Year-end force-pay of all accumulated amounts
- [ ] **Payment admin UI**:
  - Payment batch overview: period, photographers, amounts
  - Per-photographer breakdown
  - Approve / process batch
  - Mark as paid
  - Export CSV for church accounting
  - Export Incomes Register report data
- [ ] **Photographer payment view**:
  - Payment history table
  - Pending balance
  - Annual summary (downloadable)
- [ ] **Annual summary generation**:
  - Background job in January
  - Per-photographer: total earned, tax withheld, net paid
  - Email + in-app downloadable PDF

### 🛡️ Admin Dashboard (Track C)

- [ ] **Organization settings** (org admin):
  - Edit org name, logo
  - Customize consent text for this org
  - Configure payment settings (payout frequency, threshold)
  - Church year calendar preferences
- [ ] **User management** (org admin):
  - List users in this org, filter by role
  - Assign/change roles within this org
  - Invite new users to this org
  - Remove users from this org
- [ ] **Super-admin panel** (platform level):
  - Create / deactivate organizations
  - View all organizations and their stats
  - Manage super-admin users
- [ ] **Consent audit**:
  - Searchable consent record list
  - Filter by status (pending, granted, withdrawn, expired)
  - Voice recording playback
  - Export consent records (CSV)
- [ ] **Consent expiration handling**:
  - Background job: check expiring consents daily
  - 30-day warning email to uploader
  - On expiration: pull image, notify uploader + admin
  - Renewal request option
- [ ] **System analytics**:
  - Uploads per month chart
  - Usage per channel breakdown
  - Active contributors count
  - Consent status overview
  - Revenue summary
- [ ] **Consent text version management**:
  - View all versions
  - Create new version
  - Set active version
- [ ] **Event management overview**:
  - All events with upload counts
  - QR code regeneration

**Phase 3 deliverable:** Financial operations work end-to-end. Collections support campaign workflows. Admin has full oversight and audit capability.

---

## Phase 4 — Integration: Canva Plugin + Templates

> **Goal:** Social media engineers can work entirely within Canva with church-branded templates connected to the image bank.

### 🎨 Canva Plugin (Track A)

- [ ] **Canva App setup**:
  - Register Canva app in Canva Developer Portal
  - Set up Canva Apps SDK project
  - OAuth flow: authenticate against Valopankki backend
- [ ] **Content connector**:
  - Image browser in Canva sidebar
  - Thumbnail grid with filters (simplified version of library)
  - Channel auto-filter to "social media" (adjustable)
  - Search by text, tags, event, collection
  - Insert image into Canva design on selection
  - Log usage on backend (source: canva)
- [ ] **Watermark handling**:
  - Priced images: show watermarked in browse
  - On insert: serve unwatermarked, log usage + price

### 🎨 Templates (Track B — parallel with plugin)

- [ ] **Church year calendar data**:
  - Liturgical season calculation (from date → season)
  - Season metadata: name, color, themes, typical Bible readings
  - API endpoint: `GET /api/church-year/current` → current season + upcoming events
- [ ] **Template management**:
  - Admin UI: create/edit/deactivate templates
  - Fields: name, Canva template ID, season, event type, platform, thumbnail
  - Bulk tagging
- [ ] **Template suggestions in Canva**:
  - On plugin open: fetch current season from backend
  - Show suggested templates for current liturgical period
  - Filter templates by event type and platform
  - "All templates" browse option
- [ ] **Template creation workflow** (for designers):
  - Design templates in Canva
  - Register template ID in Valopankki admin
  - Tag with season, event type, platform
  - Upload thumbnail preview
  - Mark as active → visible to team in Canva plugin

### 📷 Social Media Tools (Track C — parallel)

- [ ] **Platform export presets** (if not already done in Phase 2):
  - One-click download for specific platforms
  - Smart crop with manual adjustment
- [ ] **Content calendar awareness**:
  - "Recently used by you" in library
  - "Not yet used" filter
  - Optional: tag usage to specific date/post ("Used for Instagram, March 15")
- [ ] **New photos notification**:
  - Email when new photos from a specific event are published
  - In-app "New arrivals" badge
- [ ] **Bulk download**:
  - Select multiple images from collection
  - Download as ZIP in chosen format preset

**Phase 4 deliverable:** Social media engineers can open Canva, see church-year-aware template suggestions, browse the image bank, and produce branded posts in minutes.

---

## Phase 5 — Polish & Optimize

> **Goal:** Refinement based on real-world usage feedback.

- [ ] **Performance optimization**:
  - Image lazy loading and CDN caching (if needed)
  - Database query optimization (indexes, materialized views for analytics)
  - S3 lifecycle rules for old/unused files
- [ ] **Accessibility audit** (WCAG 2.1 AA)
- [ ] **Localization**:
  - Finnish (primary)
  - Swedish (if needed for bilingual parishes)
  - English (for non-Finnish speakers)
- [ ] **Onboarding flow**:
  - First-time user walkthrough
  - Help tooltips in key areas
  - FAQ page
- [ ] **Consent renewal workflow**:
  - Automated renewal request emails before expiration
  - One-click renewal link
- [ ] **Advanced search**:
  - Similar image search (by color/composition)
  - "More like this" button on image detail
- [ ] **Usage analytics for photographers**:
  - Which photos get viewed most
  - Conversion rate: views → downloads
  - Revenue trends over time
- [ ] **Backup and disaster recovery**:
  - Automated PostgreSQL backups
  - S3 versioning or cross-region replication
  - Recovery runbook

---

## Future Phases (Not in Current Scope)

- [ ] **Cross-organization marketplace** — Shared image pool across participating organizations:
  - "Publish to marketplace" flag on images
  - Marketplace browser showing images from all participating orgs
  - Usage tracking and payment flows through source org
  - Consent withdrawal propagation across consuming orgs
  - Data processing agreements between organizations
- [ ] **Diocese-level access** — Aggregate view across all parishes in a diocese:
  - Diocese org type with read access to child parish libraries
  - Cross-parish analytics and reporting
  - Diocese-wide curated collections
- [ ] **Video support** — Upload, processing (ffmpeg), playback, Canva integration for video
- [ ] **AI tagging** — Automatic tag suggestions using image recognition
- [ ] **AI search** — Natural language search ("warm photo of people singing")
- [ ] **Public gallery** — External-facing image gallery for press or partner use
- [ ] **API for third parties** — Allow other parish systems to pull images
- [ ] **Microsoft SSO** — If church AD access becomes available
- [ ] **Mobile native app** — If web app limitations become a real problem
- [ ] **Billing infrastructure** — If Valopankki is offered as a paid service to organizations

---

## Parallel Development Summary

At any given time, 2–3 tracks can be worked on simultaneously:

| Phase | Track A | Track B | Track C | Prerequisite |
|-------|---------|---------|---------|--------------|
| 0 | Setup | Setup | Design | — |
| 1 | 🏗️ Infra | 📷 Upload | 🔒 Consent | Phase 0 complete |
| 2 | 📷 Events | 🖼️ Library | 👤 Dashboard | Phase 1 core APIs working |
| 3 | 🖼️ Collections | 💰 Payments | 🛡️ Admin | Phase 2 library API stable |
| 4 | 🎨 Canva plugin | 🎨 Templates | 📷 Social tools | Phase 3 payments working |
| 5 | Polish | Polish | Polish | Phase 4 complete |

**Critical path:** Phase 1 (consent + upload) → Phase 2 (library) → Phase 3 (payments) → Phase 4 (Canva). Infrastructure and consent are the blockers — nothing else works without them.

---

## Estimated Timeline (Solo Developer)

| Phase | Estimated Duration | Notes |
|-------|-------------------|-------|
| Phase 0 | 1 week | Setup, decisions |
| Phase 1 | 4–6 weeks | Consent module is the most complex piece |
| Phase 2 | 3–4 weeks | Library and events are well-defined |
| Phase 3 | 3–4 weeks | Payments need careful tax compliance |
| Phase 4 | 3–4 weeks | Canva SDK has a learning curve |
| Phase 5 | 2–3 weeks | Ongoing refinement |
| **Total** | **~16–22 weeks** | ~4–5 months |

With two developers working parallel tracks, this could compress to ~10–14 weeks.
