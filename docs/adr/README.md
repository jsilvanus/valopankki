# Architecture Decision Records

Architecture Decision Records (ADRs) document durable architectural choices for Valopankki, including their rationale, constraints, consequences, and validation requirements.

## Contributing

- Use the next available ADR number; do not renumber existing ADRs.
- Follow the repository's ADR structure and write clear technical English.
- Use ISO dates (`YYYY-MM-DD`).
- Mark unresolved decisions `Proposed` and identify the required reviewers.
- When an accepted decision is replaced, keep the old ADR and mark it `Superseded`, linking to the replacement.
- Keep implementation constraints concrete and testable.
- Do not use ADRs as a substitute for legal, DPO, tax, employment-law, or safeguarding review.

## Status definitions

- **Accepted** — the architectural decision has been adopted for the project. Accepted does not mean legal compliance has been certified.
- **Proposed** — the decision is under review and must not be treated as a settled requirement.
- **Superseded** — a later ADR replaces this decision; the historical record remains useful.
- **Deprecated** — the decision is no longer recommended or applicable, without necessarily having a direct replacement.

## ADRs

- [ADR 001: Technology Stack](./001-technology-stack.md) — Accepted
- [ADR 002: Small Cohesive Source Files](./002-small-cohesive-files.md) — Accepted
- [ADR 0001: Private Multi-Tenant Parish Platform](./0001-private-multi-tenant-parish-platform.md) — Accepted
- [ADR 0002: Canonical Assets and Tenant Library Entries](./0002-canonical-assets-and-tenant-library-entries.md) — Accepted
- [ADR 0003: Use-Specific and Variant-Specific Clearance](./0003-use-specific-variant-specific-clearance.md) — Accepted
- [ADR 0004: Separate Rights, Consent, Licence, and Clearance](./0004-separate-rights-consent-licence-clearance.md) — Accepted
- [ADR 0005: Human-Verified Person Linking](./0005-human-verified-person-linking.md) — Accepted
- [ADR 0006: Purpose-Based Data-Region Separation](./0006-purpose-based-data-region-separation.md) — Accepted
- [ADR 0007: PostgreSQL Row-Level Security for Tenant Isolation](./0007-postgresql-row-level-security.md) — Accepted
- [ADR 0008: Selective Cryptographic Erasure](./0008-selective-cryptographic-erasure.md) — Accepted
- [ADR 0009: External Parish Payment Processing](./0009-external-parish-payment-processing.md) — Accepted
- [ADR 0010: Employee-Created Media Rights Are Not Inferred](./0010-employee-created-media-rights-not-inferred.md) — Accepted
- [ADR 0011: Structured AI Provenance and Disclosure](./0011-structured-ai-provenance-and-disclosure.md) — Accepted
- [ADR 0012: Fail-Closed Publication and Delivery](./0012-fail-closed-publication-and-delivery.md) — Accepted
- [ADR 0013: Controller and Processor Allocation](./0013-controller-and-processor-allocation.md) — Proposed
- [ADR 0014: Lawful Basis and Special-Category Strategy](./0014-lawful-basis-and-special-category-strategy.md) — Proposed
- [ADR 0015: Children, Representatives, and Assent](./0015-children-representatives-and-assent.md) — Proposed
- [ADR 0016: Licence Activation and Media Delivery](./0016-licence-activation-and-media-delivery.md) — Proposed
- [ADR 0017: Marketplace Preview and Recipient Scope](./0017-marketplace-preview-and-recipient-scope.md) — Proposed
- [ADR 0018: Brand Kit, Multi-Asset Media Library, and Canva-First MVP](./0018-brand-kit-media-library-and-canva-first-mvp.md) — Accepted
- [ADR 0020: Optional fffleet Backend for Asset Image Variants](./0020-optional-fleet-image-processing.md) — Proposed
- [ADR 0021: ResourceSpace Connections and Collection Links](./0021-resource-space-collection-links.md) — Proposed
- [ADR 0019: Externalized GDPR Consent, Depicted-Person Contracts, and Creator Rights Vault](./0019-externalized-gdpr-and-rights-vault-contract.md) — Accepted

## Important distinction

An **Accepted** ADR records an adopted architecture decision. It does not certify GDPR, AI Act, copyright, tax, employment-law, safeguarding, or other legal compliance.

A **Proposed** ADR records an unresolved decision for formal review. It must not be treated as a settled product or implementation requirement until accepted.

Superseded and deprecated ADRs remain in the repository so that architectural history and the reasons for change are preserved.
