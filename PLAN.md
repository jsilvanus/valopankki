# Valopankki — Photo & Graphics Cloud App

## Project Plan

**Organization:** Evangelical Lutheran Church of Finland (parish-level deployment)
**Version:** 1.0 — February 2026
**Status:** Planning

---

## 1. Vision

**Valopankki** ("Light Bank") is a multi-tenant, rights-managed media library and brand kit platform for parishes and church organizations.

**Primary MVP focus:**
The system serves first as a centralized **Brand Kit and Media Library** that manages multi-format visual assets—including **SVGs** (vector parish logos, emblems, liturgical symbols), **PNGs** (transparent badges, cutouts), **photos**, and **graphics**.

The platform provides:

1. **A responsive Media Library UI** for uploading, organizing, and discovering parish brand assets and imagery.
2. **Automated Multi-Variant Generation** (inspired by `piprogram`), creating fast thumbnails, web previews, and canonical broadcast/social resolutions while preserving lossless vector originals.
3. **A Dedicated Canva API (`/api/canva/v1/`)**, completely separate from internal administration endpoints, allowing Canva designers (`dev/canva-pieco-app`) to browse thumbnails in the sidebar and insert high-resolution assets into designs.
4. **An Immutable Asset Usage Log (`AssetUsageLog`)** that records every asset use or download (especially Canva insertions with design context) and provides notification hooks to alert asset creators and brand curators.
5. **Tunnus OIDC Compliance** for centralized authentication and hierarchical group-based rights management (`[parish/<parish-slug>/]valopankki-<collection>-<rightslevel>`).

Later phases introduce crowd-sourced volunteer photo contributions with in-person voice consent, GDPR Art. 9 religious-context consent workflows, and photographer copyright compensation (käyttökorvaus) reporting.

---

## 2. Goals

- **Brand Kit & Media Library:** Provide a single source of truth for parish visual identity—logos (light, dark, monochrome, SVG), brand color codes, fonts, church-year symbols, and general media assets.
- **Multi-Format Support:** First-class handling of SVGs, PNGs with alpha transparency, JPEGs, and WebPs.
- **Automated Variant Generation:** Pre-render multi-variant sizes (thumbnails, 1080p web previews, canonical 9:16 and 16:9 resolutions) like `piprogram` to ensure instantaneous UI and Canva loading.
- **Dedicated Canva Endpoints:** Clean `/api/canva/v1/` routes for asset browsing, fast thumbnail delivery, and high-resolution asset fetching with Canva CORS.
- **Comprehensive Usage Logging & Notifications:** Track every asset use and Canva insertion; prepare notification hooks when assets are used.
- **Tunnus OIDC Integration:** Native integration with the parish's self-hosted Tunnus identity provider, mapping `groups` claims directly to tenant organizations and access tiers.
- **GDPR & Rights Management (Phase 2):** Rigorous consent management for identifiable people in religious settings (GDPR Art. 9) with instant withdrawal.
- **Copyright Compensation (Phase 3):** Track photographer payments, tax withholding, and Finnish Incomes Register reporting.
- **Multi-Tenancy:** Secure PostgreSQL Row-Level Security (RLS) isolating each parish's workspace from day one.

## 3. Non-Goals (Current Phase)

- **Subject Voice Consent Capture (Deferred to Phase 2)** — The initial MVP focuses on official brand assets, graphics, and approved parish media. Crowd-sourced photo uploads with in-person audio consent will follow in Phase 2.
- **Photographer Tax Withholding & Payouts (Deferred to Phase 3)** — Tracking compensation and Incomes Register exports is deferred until volunteer crowdsourcing is active.
- **Video Processing** — All video transcoding and streaming remains out of scope for the image/graphics library.
- **Public-Facing Storefront** — Valopankki is an authenticated, internal parish platform and Canva resource; there is no public stock photo portal.

---

## 4. User Roles

### 4.1 Volunteer Contributor

Uploads photos for free via event links or invite links. Minimal friction, no account required for one-time use. Optional account (via magic link) for tracking contributions over time.

### 4.2 Photographer (amateur, selling images)

Has an account, uploads regularly, sets prices, manages a portfolio, tracks earnings. Responds to photo briefs. Must provide tax card and personal information for copyright compensation payments.

### 4.3 Subject (person in photo)

Not a user of the app. Gives consent via voice recording on the spot or via emailed consent form. Can withdraw consent through a unique link at any time.

### 4.4 Curator

Reviews incoming uploads for quality, enriches metadata and tags, verifies consent completeness, creates seasonal collections, publishes photo briefs / "wanted" requests. Gatekeeper between upload and the public library.

### 4.5 Consumer — Designer

Browses the library visually, creates lightboxes/collections, downloads in various formats, uses the Canva plugin. Only sees fully cleared images.

### 4.6 Consumer — Social Media Engineer

Needs speed, platform-specific export presets, Canva templates tied to the church year, content usage tracking to avoid repetition.

### 4.7 Admin

User and role management, payment batch processing, consent audit, system configuration, template management.

---

## 5. Architecture

### 5.1 Frontend

- **React SPA** (Vite, ESM, Tailwind CSS)
- Responsive media library grid, brand kit manager, asset detail drawer, upload modal with type and tag selectors
- Optimized for desktop and tablet communications workstations

### 5.2 Backend

- **Node.js** (ESM, Fastify)
- **General REST API (`/api/v1/`)**: internal CRUD for assets, brand kits, collections, users, and audit history
- **Dedicated Canva API (`/api/canva/v1/`)**: dedicated route module serving the companion Canva app (`dev/canva-pieco-app`) with specific CORS configurations (`*.canva-apps.com`)
  - `GET /api/canva/v1/assets`: paginated catalog, tag/collection filtering, dimensions, thumbnail URLs
  - `GET /api/canva/v1/assets/:id/thumbnail`: fast cached 320px thumbnail delivery for the Canva sidebar
  - `GET /api/canva/v1/assets/:id/use`: serves original asset file AND creates an atomic `AssetUsageLog` entry
  - `GET /api/canva/v1/collections`: list brand kits and seasonal church-year graphic bundles
- **Background Worker (`packages/worker`)**: runs on `pg-boss` to handle multi-variant image generation and metadata extraction without blocking HTTP threads

### 5.3 Storage

- **S3-compatible Object Storage** (VersityGW on `s3.shared.local` in production, MinIO locally)
- Supports multi-format assets:
  - Vector SVGs (preserved bit-for-bit, never degraded by rasterization)
  - Transparent PNGs (logos, emblems, cutouts)
  - Photographic JPEGs and WebPs
- Multi-variant hierarchy per asset:
  - `/{org_id}/assets/{asset_id}/original.<ext>`
  - `/{org_id}/assets/{asset_id}/variants/thumb_320.<ext>`
  - `/{org_id}/assets/{asset_id}/variants/preview_1080p.<ext>`
  - `/{org_id}/assets/{asset_id}/variants/preset_<slug>.<ext>`

### 5.4 Database

- **PostgreSQL 16+** with enforced **Row-Level Security (RLS)** (ADR 0007)
- Stores: organizations, members, multi-format assets, brand kits, collections, usage logs, consent records, templates

### 5.5 Image Processing & Multi-Variant Generation

- **Sharp** (Node.js) in the background worker
- Architecture inspired by `piprogram` (`step-cache.ts`):
  - **Thumbnail:** 320px width for fast grid and Canva panel loading
  - **Web Preview:** 1080p / 1200px responsive preview
  - **Canonical Presets:** Standard broadcast and social ratios:
    - Landscape: 1920x1080 (16:9)
    - Portrait / Stories: 1080x1920 (9:16)
    - Square: 1080x1080 (1:1)
  - **Color Palette & Dominant Colors:** Extracted for brand matching
  - **SVGs:** Vector files are parsed for viewBox/dimensions, sanitized, and stored directly, generating a fallback PNG thumbnail for non-SVG consumers

### 5.6 Email

- Self-hosted mail relay (e.g., via Tunnus `/api/mail` or transactional SMTP)
- Used for: asset use notifications to creators/brand managers, and later consent forms

### 5.7 Auth & Rights Management (Tunnus OIDC Compliance)

- **Authentication via Tunnus OIDC** (`tunnus.riihimaenseurakunta.fi`)
- Standard OpenID Connect Authorization Code + PKCE and Bearer token verification
- **Hierarchical Group Claims Parsing:**
  - Evaluates the user's `groups` claim in Tunnus:
    ```text
    [parish/<parish-slug>/]valopankki-<collection>-<rightslevel>
    ```
  - **Parish Prefix (`parish/<parish-slug>/`):** Automatically maps to the tenant `Organization`, binding the transaction context for PostgreSQL RLS.
  - **Collection Scope (`<collection>`):** e.g. `brand`, `general`, `announcements`, `all`.
  - **Rights Level (`<rightslevel>`):**
    - `viewer`: Can browse assets and insert into Canva / download web variants
    - `uploader`: Can contribute new photos and graphics
    - `editor`: Can create brand kits, edit metadata, tag church-year seasons, and organize collections
    - `admin`: Full tenant administration, member management, and audit log review
- Fallback mock OIDC handler for isolated local development and automated CI testing

### 5.8 Multi-Tenancy

Valopankki is designed as a **multi-tenant platform** from day one. This means multiple parishes or organizations can use a single deployment, each with fully isolated data.

**Core principles:**

- Every data table that contains organization-specific data has an `org_id` column
- All API queries are scoped by the current user's active organization
- A user can belong to multiple organizations (e.g., a photographer contributing to two parishes, or a diocese admin overseeing several parishes)
- Roles are per-organization — you could be a curator in one parish and a consumer in another
- S3 storage is namespaced by organization: `/{org_id}/originals/...`, `/{org_id}/thumbnails/...`

**Organization types:**

- **Parish** — the primary unit. Manages its own images, users, consent, and payments.
- **Diocese** — a future possibility. Could have read access across its parishes' libraries.
- **Custom** — any organization that wants to use Valopankki (e.g., a church camp organization, a missions organization)

**Data isolation:**

- Strict: an org can never accidentally see another org's data
- Application-level enforcement via middleware (every request injects `org_id` from session)
- Database-level enforcement via PostgreSQL Row-Level Security (RLS) policies as a safety net

**Organization management:**

- Super-admin (platform level) can create new organizations
- Each organization has its own admin(s) who manage users and settings within their org
- Organization settings: name, logo, consent text customization, payment configuration, church year calendar preferences

**Future: Cross-organization sharing (marketplace)**

- Not built now, but the architecture supports it
- An image could be flagged as "available for sharing" with other orgs
- A shared marketplace view would show images from all participating orgs
- Usage tracking and payments would still flow through the source org
- Consent withdrawal at the source would propagate to all consuming orgs
- A diocese-level organization could aggregate images from all its parishes

### 5.9 Hosting

- **Hetzner VPS** (or similar EU-based)
- Co-located with S3 storage for low latency
- All data stays within the EU (Finland/Germany)

---

## 6. Modules

### 6.1 Events & Upload Links

**Event creation** (by curator or comms person):

- Name, date, location, description
- Generates a unique upload link and QR code
- QR code can be printed on event programs, displayed on digital signage, shared in WhatsApp groups

**Event upload page** (no login required):

- Mobile-optimized, works on phone camera roll
- Contributor enters: name and email
- Selects photos from camera roll
- Per-photo (or batch): "Are there identifiable people?" yes/no
- Accepts a plain-language sharing statement (not legalese)
- If identifiable people → guided consent wizard
- Thank-you screen with contribution count

**Open upload link** — same flow, not tied to a specific event, for general contributions.

**Pre-filled context** — photos uploaded through an event link are automatically tagged with the event name, date, and location.

### 6.2 Upload Module

**For volunteers** (via event/invite link):

- Minimal flow: drop photos → people identifiable? → done
- Defaults: **free, all channels enabled**
- No pricing fields visible unless explicitly expanded ("Want to set a price?")
- Batch upload with shared defaults

**For photographers** (logged-in account):

- Richer upload view
- Batch upload with shared defaults (event, price, channels) and per-image override
- Draft mode — save uploads and return to complete metadata/consent later
- Price field prominent with suggested ranges (see 6.8)
- Credit name field
- Allowed channels: social media, web pages, print (checkboxes)

**Automatic processing on upload:**

- EXIF extraction (date, camera; GPS stripped from public copies)
- Resolution and DPI detection
- Quality badge assignment:
  - **Print-ready**: ≥300 DPI at A5+ size
  - **Web-quality**: ≥72 DPI, ≥1200px on longest side
  - **Social-only**: below web-quality thresholds
- Dominant color palette extraction (3–5 colors)
- Blur detection warning
- Thumbnail generation (grid, detail, lightbox sizes)
- Watermarked preview generation (for priced images)

### 6.3 Consent Module (GDPR)

This is the legally critical core of the application. Photos at church events may reveal religious affiliation, triggering GDPR Art. 9 requirements for **explicit consent**.

#### Guided Wizard Flow

Not a form — a step-by-step conversation, plain Finnish language, mobile-friendly.

1. "Are there identifiable people in this photo?" → Yes / No
2. "Let's get permission from each person. Who is the first person?" → Enter name
3. "Is [name] here with you right now?"
   - **Yes** → Voice consent path
   - **No** → Email consent path
4. "Anyone else in the photo?" → Yes (repeat) / No (done)

#### Voice Consent Path (on-the-spot at events)

- App displays consent text on screen in plain Finnish
- Subject reads aloud, or photographer reads and subject verbally confirms
- Audio recorded via MediaRecorder API in browser
- Stored as **WAV** in S3 (legally defensible as unedited)
- Metadata links recording to image and person

#### Email Consent Path

- Photographer enters subject's name and email
- System sends consent form with full GDPR-required information
- Subject consents via form: checkbox + typed name, timestamped with IP
- Reminder email at 3 days
- After 14 days without response: uploader notified, image stays in draft

#### Consent Text Must Include

- Purpose: church communications (social media, website, printed materials)
- Data controller: parish name and contact
- **Religious context disclosure**: "These images will be used in communications by the Evangelical Lutheran Church of Finland, which may reveal your participation in religious activities."
- Specific channels the image may be used in
- Expiration date
- Right to withdraw at any time
- Contact information for withdrawal and DPO
- How to exercise rights under GDPR

#### Consent Record Stores

- Subject name and contact
- Image reference
- Allowed channels
- Timestamp of consent
- Method (voice recording S3 reference / email form submission)
- Consent text version used
- Expiration date
- Unique withdrawal token / link

#### Withdrawal

- Every consent communication includes a unique withdrawal link
- Withdrawal is immediate — image is pulled from the library
- Curator and uploader are notified
- If any one subject withdraws, the image is removed entirely

#### Expiration

- Background job monitors consent expiration dates
- 30 days before expiration: notify uploader
- On expiration: image removed from library, uploader and admin notified
- Option to request consent renewal via email

#### Consent Text Versioning

Store which version of the consent text was used for each record. Changes to the text do not invalidate past consents, but new consents use the current version.

### 6.4 Curator Dashboard

**Image flow:** Upload → Draft → Ready for review → Curator review → Published (visible in library)

**Review queue:**

- Incoming images as thumbnail grid
- Quick-action buttons: approve, reject (with reason), flag for more info
- Consent status indicator per image (all people consented? any pending?)

**Curator actions:**

- Approve / reject with reason (reason sent to uploader)
- Add/edit tags and descriptions
- Flag quality issues
- Verify consent completeness
- Merge duplicates
- Assign to seasonal or curated collections

**Quality gates for publishing:**

- Minimum resolution for allowed channels
- All consent records complete (no pending)
- At least one channel selected

**Photo Briefs / "Wanted" Board:**

- Curator creates briefs: "We need autumn exterior shots of the church," "Looking for candid photos from youth activities"
- Briefs visible to logged-in uploaders
- Photographers can respond by uploading tagged to a brief
- Brief includes suggested price range and preferred style

**Curated Collections:**

- "Advent 2026," "Summer camp highlights," "Church exteriors all seasons," "Confirmation"
- Featured sets in the library for consumers

### 6.5 Image Library (Consumer View)

The consumer-facing heart of the app. Must feel like a professional stock photo site.

**Visual-first grid:**

- Large thumbnails, minimal clutter
- On each thumbnail:
  - Channel icons (📱 social, 🌐 web, 🖨️ print)
  - Free / price badge
  - Quality badge (print-ready, web, social-only)
- Priced images show watermarked preview

**Search and filters:**

- Channel availability (social, web, print)
- Price (free / paid / max budget)
- Color palette (click a dominant color → find matching images)
- Orientation (landscape, portrait, square)
- Date range and event
- Visual tags (people, nature, interior, ceremony, music, etc.)
- Text search across titles, descriptions, tags
- Collection (curated or personal)
- Brief (photos responding to a specific brief)

**Image detail view:**

- Large preview
- Crop ratio overlay tool (visual guide only, non-destructive):
  - Instagram square (1:1)
  - Instagram story (9:16)
  - Facebook post (1.91:1)
  - Facebook cover (2.63:1)
  - A4 print (1:1.41)
  - 16:9 widescreen
- Full metadata: resolution, dimensions, DPI, color space, file size
- Allowed channels and price
- Photographer credit name
- Download options

**Download options with platform presets:**

- Original (full resolution, as uploaded)
- Print-optimized (full res, high-quality JPEG or TIFF)
- Web-optimized (sRGB, 72 DPI, max 2000px)
- Instagram post (1080×1080, smart crop)
- Instagram story (1080×1920, smart crop)
- Facebook post (1200×630, smart crop)
- Facebook cover (1920×1005, smart crop)
- Custom dimensions
- Smart crop with manual adjustment option

**Download triggers usage log** (who, when, which channel, price at time of use).

**Critical rule:** Only fully cleared images appear. No "pending consent" indicators, no greyed-out images. If it's not ready, it doesn't exist in this view.

**Freshness helpers:**

- "Not yet used" filter — images nobody has downloaded yet
- "Recently used by you" section — avoid repetition
- "New arrivals" — latest published images

### 6.6 Lightboxes / Collections

- Consumers create named collections ("Advent 2026 campaign," "Confirmation brochure")
- Add/remove images from any collection
- Share a collection with a colleague via link
- Collections persist across sessions
- Curated collections (by curator) appear as featured sets

### 6.7 Uploader Dashboards

#### Volunteer View ("My Contributions")

Simple, warm, gratitude-focused:

- Photo grid of your uploads
- Per-image: "Used X times"
- Total: "You've contributed 47 photos this year. Thank you! 🙏"
- Consent status per image (all clear ✅, pending ⏳, action needed ⚠️)
- Ability to edit details or remove an image
- Magic link access — no password needed

#### Photographer View ("My Portfolio")

Everything above, plus:

- Earnings summary: total earned, pending, last payment
- Per-image usage and revenue breakdown
- Price management per image or bulk
- Analytics: most viewed, most used, which channels
- Active briefs they could respond to
- Credit name management
- Tax card and payment info management

#### Usage Notifications (both)

Optional email when your photo is used:

- "Your photo from the Midsummer Service was shared on the parish Instagram today!"
- Include context (which channel, date)

#### Annual Summary (both)

Year-end email (January):

- Photos contributed, times used, earnings (if any), most popular photo
- Warm, appreciative tone
- For photographers: annual total for tax reference

### 6.8 Payment / Compensation Module

#### Legal Framework

Copyright compensation payments ("käyttökorvaus") under Finnish tax law:

- The parish **must withhold tax** (ennakonpidätys) from each payment
- The photographer must provide a **tax card for copyright compensation** or accept the default 60% withholding rate
- Payments must be **reported to the Incomes Register** (tulorekisteri)
- **No social security contributions** are required (not salary)
- **VAT-exempt** — copyright royalties are outside the scope of VAT regardless of amount
- The photographer's **personal ID** (henkilötunnus) is required for Incomes Register reporting

#### Photographer Registration (when first setting a price)

Collect:

- Full legal name
- Personal ID (henkilötunnus) — stored encrypted
- IBAN
- Tax card information (or explicit acceptance of 60% default rate)

Explain clearly in plain Finnish:

- The parish is legally required to withhold tax and report to the Incomes Register
- Copyright compensation does not accrue pension or social security benefits
- No VAT is charged on copyright compensation

#### Suggested Pricing

Help photographers who don't know what to charge:

- Social-only use: €5–15 suggested
- Web use: €10–25 suggested
- Print use: €15–50 suggested
- These are suggestions only — photographer sets the actual price

#### Per-Use Tracking

- Each download/use of a priced image creates a usage log entry with the price at time of use
- Amounts accumulate per photographer

#### Payout Processing (admin, monthly or quarterly)

- Calculate tax withholding per photographer based on tax card rate
- Generate payment batch:
  - Net amount (after withholding) → photographer's IBAN
  - Withheld tax → Tax Administration
- Generate Incomes Register report data (CSV or API-compatible)
- Admin reviews and confirms before execution
- Church accounting processes the actual bank transfers and Incomes Register submission

#### Minimum Payout Threshold

- Suggested €50 — amounts below accumulate to next period
- Photographer can see pending balance at any time
- All accumulated amounts are paid out at year-end regardless of threshold

#### Annual Tax Summary

- Generate per-photographer annual total
- Email to photographer in January
- Available in photographer dashboard for download

### 6.9 Canva Plugin

**Content connector** using Canva Apps SDK:

- OAuth authentication against the backend
- Image browser in Canva sidebar with filters
- Channel auto-set to "social media" in Canva context (adjustable)
- Selecting an image inserts it into the design and logs usage on the backend

**Church Year Template Library:**

- Templates organized by:
  - Liturgical season (Advent, Christmas, Epiphany, Lent, Easter, Pentecost, Trinity, general)
  - Event type (service, concert, camp, meeting, funeral, wedding, baptism, confirmation)
  - Platform (Instagram post, Instagram story, Facebook post, Facebook event cover)
- Templates follow church visual identity — consistent fonts, colors, logo placement
- Placeholder image areas connect to the image bank
- Template suggestions driven by current date in the church year calendar

**Workflow:**

1. Social media engineer opens Canva
2. Sees suggested templates for this week's liturgical season
3. Picks a template
4. Browses parish image bank in the sidebar
5. Drops a photo in
6. Edits text (event details, Bible verse, time/place)
7. Exports → done. Five minutes from start to published post.

**Template management:**

- Designers or admins create and maintain templates
- Tag by season, event type, platform
- Push new templates to the team with notifications

### 6.10 Admin Dashboard

- User and role management
- Consent audit log (searchable, exportable, with voice recording playback)
- Payment batch processing and history
- Incomes Register export
- System-wide analytics:
  - Uploads per month
  - Usage per channel
  - Active contributors
  - Consent status overview
  - Revenue summary
- Church year calendar configuration
- Event management overview
- Consent text version management

---

## 7. Data Model

### Organization

| Field       | Type              | Notes                                                |
| ----------- | ----------------- | ---------------------------------------------------- |
| id          | UUID              | Primary key                                          |
| name        | string            | e.g., "Helsingin seurakunta"                         |
| slug        | string            | Unique, for URLs: valopankki.fi/helsingin-seurakunta |
| type        | enum              | parish, diocese, custom                              |
| logo_s3_key | string (nullable) |                                                      |
| settings    | jsonb             | Consent text customization, payment config, etc.     |
| created_at  | timestamp         |                                                      |

### OrganizationMember

| Field     | Type      | Notes                                             |
| --------- | --------- | ------------------------------------------------- |
| org_id    | UUID      | FK → Organization                                 |
| user_id   | UUID      | FK → User                                         |
| role      | enum      | volunteer, photographer, curator, consumer, admin |
| joined_at | timestamp |                                                   |

> A user can belong to multiple organizations with different roles in each. This replaces a single `role` field on the User table.

### User

| Field              | Type               | Notes                                  |
| ------------------ | ------------------ | -------------------------------------- |
| id                 | UUID               | Primary key                            |
| name               | string             | Display name                           |
| email              | string             | Unique, globally                       |
| credit_name        | string             | Optional, for photo credits            |
| personal_id        | string (encrypted) | Henkilötunnus, for tax reporting       |
| bank_iban          | string (encrypted) | For payments                           |
| tax_card_rate      | decimal            | Withholding %, null = 60% default      |
| auth_method        | enum               | magic_link, microsoft_sso, google      |
| notification_prefs | jsonb              | Email notification settings            |
| is_super_admin     | boolean            | Platform-level admin (can create orgs) |
| created_at         | timestamp          |                                        |

> Financial fields (personal_id, bank_iban, tax_card_rate) are global to the user, not per-org. A photographer has one bank account regardless of which parishes they contribute to.

### Event

| Field             | Type      | Notes                        |
| ----------------- | --------- | ---------------------------- |
| id                | UUID      | Primary key                  |
| org_id            | UUID      | FK → Organization            |
| name              | string    |                              |
| date              | date      |                              |
| location          | string    |                              |
| description       | text      |                              |
| upload_link_token | string    | Unique, for upload URL       |
| qr_code_s3_key    | string    | S3 reference to generated QR |
| created_by        | UUID      | FK → User                    |
| created_at        | timestamp |                              |

### Asset

| Field                   | Type               | Notes                                        |
| ----------------------- | ------------------ | -------------------------------------------- |
| id                      | UUID               | Primary key                                  |
| org_id                  | UUID               | FK → Organization                            |
| uploader_id             | UUID               | FK → User                                    |
| brand_kit_id            | UUID (nullable)    | FK → BrandKit                                |
| event_id                | UUID (nullable)    | FK → Event (Phase 2)                         |
| brief_id                | UUID (nullable)    | FK → Brief (Phase 3)                         |
| s3_original_key         | string             | Original uploaded master                     |
| file_name               | string             | Original filename                            |
| format                  | enum               | svg, png, jpeg, webp                         |
| kind                    | enum               | logo, symbol, graphic, photo, badge, palette |
| mime_type               | string             | e.g. image/svg+xml, image/png                |
| status                  | enum               | draft, published, archived, withdrawn        |
| title                   | string             | Asset display name                           |
| description             | text (nullable)    |                                              |
| tags                    | text[]             | Search and categorization tags               |
| width                   | integer (nullable) | Pixels (null for unbounded vector SVG)       |
| height                  | integer (nullable) | Pixels                                       |
| aspect_ratio            | decimal (nullable) | Width / height ratio                         |
| file_size_bytes         | bigint             |                                              |
| dominant_colors         | text[]             | Extracted hex codes                          |
| is_brand_asset          | boolean            | If true, pinned to brand kit view            |
| has_identifiable_people | boolean            | Phase 2 GDPR flag                            |
| created_at              | timestamp          |                                              |
| updated_at              | timestamp          |                                              |

### AssetVariant

| Field           | Type      | Notes                                                               |
| --------------- | --------- | ------------------------------------------------------------------- |
| id              | UUID      | Primary key                                                         |
| asset_id        | UUID      | FK → Asset                                                          |
| variant_type    | enum      | thumb_320, preview_1080p, landscape_16_9, portrait_9_16, square_1_1 |
| s3_key          | string    | Storage key for the rendered variant                                |
| format          | string    | webp, png, jpeg                                                     |
| width           | integer   | Resolution width                                                    |
| height          | integer   | Resolution height                                                   |
| file_size_bytes | bigint    |                                                                     |
| created_at      | timestamp |                                                                     |

### BrandKit

| Field          | Type            | Notes                                             |
| -------------- | --------------- | ------------------------------------------------- |
| id             | UUID            | Primary key                                       |
| org_id         | UUID            | FK → Organization                                 |
| name           | string          | e.g. "Riihimäen seurakunta pääbrändi"             |
| primary_colors | text[]          | Hex color codes (e.g. primary, secondary, accent) |
| fonts          | jsonb           | Recommended font families and usages              |
| guidelines     | text (nullable) | Usage instructions for logos and graphics         |
| active         | boolean         |                                                   |
| created_at     | timestamp       |                                                   |

### AssetUsageLog

| Field              | Type                 | Notes                                          |
| ------------------ | -------------------- | ---------------------------------------------- |
| id                 | UUID                 | Primary key                                    |
| org_id             | UUID                 | FK → Organization                              |
| asset_id           | UUID                 | FK → Asset                                     |
| user_id            | UUID (nullable)      | FK → User (or Canva client identifier)         |
| channel            | enum                 | canva, web_download, cms, print                |
| canva_design_id    | string (nullable)    | Unique ID of the Canva design if used in Canva |
| canva_design_title | string (nullable)    | Title of the Canva presentation/social post    |
| client_ip          | string (nullable)    |                                                |
| user_agent         | string (nullable)    |                                                |
| notified           | boolean              | False until notification hook processes entry  |
| notified_at        | timestamp (nullable) | When creator/curator was alerted               |
| timestamp          | timestamp            | Default `now()`                                |

### ConsentRecord

| Field                | Type                 | Notes                                |
| -------------------- | -------------------- | ------------------------------------ |
| id                   | UUID                 | Primary key                          |
| image_id             | UUID                 | FK → Image                           |
| subject_name         | string               |                                      |
| subject_email        | string (nullable)    |                                      |
| method               | enum                 | voice, email                         |
| status               | enum                 | pending, granted, withdrawn, expired |
| s3_voice_key         | string (nullable)    | WAV recording reference              |
| consent_text_version | integer              | Which version was used               |
| granted_at           | timestamp (nullable) |                                      |
| expires_at           | timestamp            |                                      |
| withdrawn_at         | timestamp (nullable) |                                      |
| withdrawal_token     | string               | Unique, for withdrawal URL           |
| ip_address           | string (nullable)    | For email consent                    |
| created_at           | timestamp            |                                      |

### Brief

| Field               | Type               | Notes             |
| ------------------- | ------------------ | ----------------- |
| id                  | UUID               | Primary key       |
| org_id              | UUID               | FK → Organization |
| title               | string             |                   |
| description         | text               |                   |
| suggested_price_min | decimal (nullable) |                   |
| suggested_price_max | decimal (nullable) |                   |
| style_notes         | text (nullable)    |                   |
| status              | enum               | active, closed    |
| created_by          | UUID               | FK → User         |
| created_at          | timestamp          |                   |

### Collection

| Field       | Type              | Notes                |
| ----------- | ----------------- | -------------------- |
| id          | UUID              | Primary key          |
| org_id      | UUID              | FK → Organization    |
| owner_id    | UUID              | FK → User            |
| name        | string            |                      |
| share_token | string (nullable) | For sharing via link |
| type        | enum              | personal, curated    |
| season      | string (nullable) | Church year season   |
| created_at  | timestamp         |                      |

### CollectionAsset

| Field         | Type      | Notes           |
| ------------- | --------- | --------------- |
| collection_id | UUID      | FK → Collection |
| asset_id      | UUID      | FK → Asset      |
| added_at      | timestamp |                 |

### Payment

| Field                     | Type                 | Notes                    |
| ------------------------- | -------------------- | ------------------------ |
| id                        | UUID                 | Primary key              |
| org_id                    | UUID                 | FK → Organization        |
| uploader_id               | UUID                 | FK → User                |
| gross_amount              | decimal              | Before tax               |
| tax_withheld              | decimal              |                          |
| net_amount                | decimal              | After tax                |
| status                    | enum                 | pending, processed, paid |
| period                    | string               | e.g., "2026-Q1"          |
| processed_at              | timestamp (nullable) |                          |
| paid_at                   | timestamp (nullable) |                          |
| reference                 | string (nullable)    | Bank transfer reference  |
| incomes_register_reported | boolean              |                          |

### Template

| Field             | Type              | Notes                                 |
| ----------------- | ----------------- | ------------------------------------- |
| id                | UUID              | Primary key                           |
| org_id            | UUID              | FK → Organization                     |
| name              | string            |                                       |
| canva_template_id | string            |                                       |
| season            | string (nullable) | Church year season                    |
| event_type        | string (nullable) |                                       |
| platform          | string            | instagram_post, instagram_story, etc. |
| thumbnail_s3_key  | string (nullable) |                                       |
| created_by        | UUID              | FK → User                             |
| active            | boolean           |                                       |
| created_at        | timestamp         |                                       |

### Notification

| Field        | Type            | Notes                                               |
| ------------ | --------------- | --------------------------------------------------- |
| id           | UUID            | Primary key                                         |
| org_id       | UUID            | FK → Organization                                   |
| user_id      | UUID            | FK → User                                           |
| type         | enum            | usage, consent_reminder, payment, new_photos, brief |
| reference_id | UUID (nullable) | Polymorphic reference                               |
| message      | text            |                                                     |
| read         | boolean         |                                                     |
| created_at   | timestamp       |                                                     |

### ConsentTextVersion

| Field      | Type            | Notes                                                         |
| ---------- | --------------- | ------------------------------------------------------------- |
| id         | integer         | Auto-increment                                                |
| org_id     | UUID            | FK → Organization (each org can customize their consent text) |
| text_fi    | text            | Finnish consent text                                          |
| text_en    | text (nullable) | English version                                               |
| active     | boolean         | Currently used version                                        |
| created_at | timestamp       |                                                               |
| created_by | UUID            | FK → User                                                     |

---

## 8. GDPR Compliance Checklist

- [ ] Privacy policy specific to this service (Finnish and English)
- [ ] Data processing record (Art. 30) — **per organization** (each org is its own data controller)
- [ ] DPO contact information (diocese level or per organization)
- [ ] Explicit consent mechanism satisfying Art. 9 for religious context
- [ ] Consent text specifically mentions association with religious organization
- [ ] Consent text versioning — past consents remain valid under their version
- [ ] Consent text customizable per organization (different parish names, DPO contacts)
- [ ] Consent withdrawal process with immediate effect on image availability
- [ ] Consent expiration monitoring with 30-day advance warning
- [ ] Consent renewal workflow
- [ ] Right to erasure handling (subject can request full data deletion)
- [ ] Data retention policy (how long images, consent recordings, personal data are kept)
- [ ] Voice consent recordings stored securely with access logging
- [ ] Personal ID and bank info stored encrypted at rest
- [ ] Audit log for all consent-related actions
- [ ] Regular consent audit capability for admins
- [ ] **Multi-tenant data isolation** — org A can never access org B's data, consent records, or images
- [ ] **Data processing agreement** framework for future cross-org sharing (marketplace phase)

---

## 9. Finnish Tax Compliance (Käyttökorvaus)

- [ ] Collect photographer's henkilötunnus and tax card info before first payment
- [ ] Withhold tax from each payment per tax card rate (default 60% without card)
- [ ] Report all payments to the Incomes Register (tulorekisteri)
- [ ] No social security contributions required
- [ ] No VAT on copyright compensation
- [ ] Track annual totals per photographer
- [ ] Generate annual tax summary for photographers (January)
- [ ] Maintain minimum payout threshold (€50 suggested)
- [ ] Year-end payout of all accumulated amounts regardless of threshold
- [ ] Export payment data in format compatible with church accounting systems

---

## 10. Open Questions

1. **Microsoft SSO** — Can we get access to the church's Azure AD for employee authentication? If so, this simplifies employee onboarding significantly. If not, magic link + Google login covers our needs.

2. **Microsoft email** — Can we use the church's Exchange/Microsoft 365 for transactional emails? If not, we need a separate email service.

3. **Church visual identity** — Is there an existing brand guide (fonts, colors, logo) for the templates?

4. **Curator staffing** — Who will serve as curator(s) in practice? One person or a small team? This affects workflow design.

5. **Tax card integration** — Can the parish accounting system query the Tax Administration's Vero API for tax card data, or must photographers provide their tax cards manually?

6. **Incomes Register** — Does the parish already have a process for Incomes Register submissions? What format do they need?

7. **Church year calendar** — What data source should we use for the liturgical calendar (for template suggestions)? Kirkkovuosi.fi or an internal source?

8. **Existing infrastructure** — What servers, domains, and services does the parish already have available?

9. **Multi-tenant pricing model** — If offering Valopankki as a service to other parishes, what's the pricing model? Free for all Lutheran parishes? Subscription? Per-image? This affects whether we need billing infrastructure.

10. **Diocese involvement** — Would dioceses want aggregate access across their parishes' libraries? This affects how we design organization hierarchy.

11. **Domain and branding** — Should it be valopankki.fi with org subdomains (helsinki.valopankki.fi) or path-based (valopankki.fi/helsinki)? Or custom domains per org?

12. **Cross-org photographer identity** — A photographer contributing to multiple parishes has one bank account and tax identity. Payments from different orgs need to be aggregated for annual tax summaries. Verify with church accounting how this should work.
