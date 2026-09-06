# ADR 0006: Purpose-Based Data-Region Separation

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/05-security-and-data-regions.md`, ADR 0005
- Supersedes:
- Superseded by:

## Context

Valopankki handles ordinary catalogue data alongside subject identity and consent evidence, financial data, audit records, and analytics. Keeping all information in one unrestricted data surface increases the impact of a privilege error and encourages inappropriate joins.

Logical separation is needed even when some regions use PostgreSQL. Some categories also warrant stronger physical or equivalent isolation.

## Decision drivers

- Minimise access to sensitive data.
- Separate purpose and retention domains.
- Reduce accidental joins and data leakage.
- Keep object storage and encryption controls independent.
- Permit scoped service-to-service assertions.

## Considered options

### One database and one schema

Pros: simplest development. Cons: broad access surface and weak purpose separation.

### One database with schemas

Pros: clearer boundaries with moderate operational cost. Cons: schemas alone are not sufficient physical isolation and can still permit broad cross-schema access.

### Purpose-based databases and services

Pros: stronger access boundaries and clearer ownership. Cons: more operational complexity and cross-region integration work.

### Database per tenant

Pros: strong tenant separation. Cons: difficult migrations, central marketplace features, analytics, and operations at parish scale.

## Decision

Use seven logical data regions:

1. platform identity and tenancy;
2. media catalogue and parish libraries;
3. rights and marketplace;
4. subject identity and consent;
5. finance and payment export;
6. audit and compliance;
7. analytics and search.

Use stronger physical or equivalent isolation for subject identity and consent, finance and payment data, and media object storage.

The recommended deployment direction is:

- `valopankki_core` for platform/tenancy and ordinary application data;
- `valopankki_vault` for subject identity and consent;
- `valopankki_finance` for financial obligations and exports;
- separate object storage with independent access policies;
- separate search index;
- separate analytics store;
- central KMS or HSM for key management;
- restricted audit storage.

These names describe deployment direction, not a requirement that every service use a separate process from day one.

Cross-region references use opaque identifiers. Services should avoid broad cross-database joins and instead exchange scoped assertions such as consent compatibility, licence validity, clearance, and reconciliation state.

Catalogue services do not receive legal names, guardian documents, contact values, or raw consent evidence. Finance services do not receive depicted-person identity or consent information. Search and analytics do not index subject names, contact details, bank details, consent evidence, face embeddings, or inferred sensitive attributes.

Account identity, contributor identity, payee identity, rights-holder identity, and depicted-person identity remain separate models even if they refer to the same natural person.

## Consequences

### Positive

- Sensitive information is harder to access accidentally.
- Retention and erasure can follow purpose-specific policies.
- Compromise of a catalogue service does not automatically expose the identity vault.
- Search and analytics can be designed without sensitive identity fields.

### Negative

- More databases/stores and service interfaces may be required.
- Cross-region operations require explicit contracts and identifiers.
- Testing and observability must cover boundaries as well as application behavior.

### Risks and mitigations

**False sense of isolation:** schemas and logical regions are not treated as complete security boundaries.

**Over-broad service credentials:** issue least-privilege credentials per region/service.

**Sensitive leakage through search:** define explicit field allowlists and automated index-content tests.

**Inconsistent identifiers:** use opaque stable IDs and explicit mapping services where required.

## Compliance and security impact

Purpose-based separation supports data minimisation, access control, retention, auditability, and controlled processing. It is an architectural measure, not a legal conclusion about applicable processing purposes or retention periods.

## Implementation constraints

- PostgreSQL schemas alone are not treated as rigid physical security boundaries.
- Cross-region references use opaque identifiers.
- No broad joins from catalogue/search/analytics into the subject vault.
- Sensitive object storage has independent access control.
- KMS/HSM keys are managed outside ordinary application tables.
- Service interfaces expose scoped assertions rather than raw sensitive records.

## Validation

Verify database roles and grants, service credentials, network paths, search-index contents, analytics extracts, object-storage policies, and cross-region API payloads. Attempt unauthorised access from each region and confirm denial.

## Revisit conditions

Reconsider if deployment scale, regulatory requirements, managed infrastructure, or service boundaries make stronger or simpler physical separation appropriate.
