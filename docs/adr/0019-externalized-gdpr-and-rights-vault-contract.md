# ADR 0019: Externalized GDPR Consent, Depicted-Person Contracts, and Creator Rights Vault

- Status: Accepted
- Date: 2026-11-27
- Decision owners: Valopankki project, Parish Privacy & Architecture Team
- Related documents: `PLAN.md`, `TODO.md`, `docs/data_model`, ADR 0003, ADR 0004, ADR 0005, ADR 0006, ADR 0008, ADR 0009, ADR 0012, ADR 0015, ADR 0018
- Supersedes: Embedded vault/consent/payee table assumptions in `PLAN.md` (§6.3, §6.8, §7) and `TODO.md` (Phases 2–3)

## Context

ADR 0006 established that subject identity, consent evidence, guardian authority, and sensitive payee details belong in an isolated vault region (`valopankki_vault`) separate from the media catalogue (`valopankki_core`), exchanging opaque identifiers and scoped clearance assertions rather than sharing tables.

Furthermore, GDPR permissions and rights agreements extend across the wider parish ecosystem beyond Valopankki static assets—including **minors in YouTube worship service livestreams (`pitube` / `vuorot`)**, **bidirectional multi-asset creator copyright offers and counter-offers**, **non-opt-out paid model/appearance contracts**, and **other parish services (`rukous`, `paikalla`, `kuvarasto`)**.

## Decision

Decouple all GDPR consents, guardian/minor permissions, appearance contracts, creator IP offer/counter-offer negotiations, and encrypted payee financial profiles into a dedicated standalone repository and service:

- **Development repository:** `jsilvanus/simple-gdpr-storage` (`dev/simple-gdpr-storage`)
- **Deployment repository:** `riksunsrk/gdpr` (`deploy/gdpr`, internal mesh `http://gdpr-app:3000`, public portal `https://gdpr.riihimaenseurakunta.fi`)
- **Governing contract:** `dev/simple-gdpr-storage/openapi/openapi.yaml`

### Architectural Boundary Between `valopankki` and `simple-gdpr-storage`

1. **Zero Subject or Payee PII in Valopankki:**
   - Valopankki does **not** store subject legal names, emails, phone numbers, guardian documents, unedited voice consent WAVs, withdrawal tokens, _henkilötunnus_, IBANs, or tax cards.
   - Valopankki stores media files, variants, human-reviewed normalized bounding boxes (`externalSlotRef` per ADR 0005), collections, brand kits, and `AssetUsageLog`.
2. **Browser-Direct Capture & Multi-Asset Sessions:**
   - On upload or curator review of `1..N` assets, Valopankki registers opaque target/slot IDs (`POST /api/v1/targets/batch`) and launches a browser-direct session (`POST /api/v1/sessions`) passing short-lived presigned preview URLs.
   - Contributors, depicted people, paid models, and guardians toggle individual assets, verify via OTP/voice/web, negotiate counter-offers, or withdraw GDPR consents directly on `gdpr.riihimaenseurakunta.fi`.
3. **Hybrid Clearance Enforcement (Fast Browsing + Fail-Closed Delivery):**
   - **Cached Summary:** Valopankki caches non-PII clearance metadata (`overall_status`, `cleared_channels`, `credit_line`, `usable_until`) updated via HMAC-SHA256 webhooks (`clearance.updated`, `agreement.formed`, `permission.withdrawn`, `permission.expired`) so catalog and Canva sidebar queries stay fast and local.
   - **Synchronous Pre-Delivery Check (ADR 0012):** Immediately prior to serving a high-resolution download or `/api/canva/v1/assets/:id/use` for any asset requiring IP or person clearance, Valopankki calls `POST /api/v1/clearances/evaluate` on `simple-gdpr-storage` and fails closed if denied, expired, or unreachable.
4. **Auditable Withdrawal Receipts:**
   - When `simple-gdpr-storage` dispatches `permission.withdrawn` (for revocable `explicit_consent` items; never for `contract` items), Valopankki immediately marks affected assets/variants `withdrawn` (or narrows allowed channels) and returns an acknowledgement receipt including historical `AssetUsageLog` counts.

## Consequences

### Positive

- Keeps Valopankki focused on high-performance multi-format media management, Brand Kits, Canva integration, and MCP tools.
- Eliminates high-risk PII, voice recordings, and _henkilötunnus_/IBAN encryption scope from the media library database and backups.
- Shares one battle-tested GDPR, minor/guardian, and offer/counter-offer vault across Valopankki, YouTube worship streams (`pitube`), and other parish apps.

### Negative / Trade-offs

- Requires maintaining versioned compatibility against `simple-gdpr-storage/openapi/openapi.yaml`.
- Synchronous pre-delivery checks make `simple-gdpr-storage` availability an operational dependency for non-brand/identifiable media downloads (intentionally failing closed per ADR 0012).
