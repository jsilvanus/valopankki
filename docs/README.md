# Valopankki planning documents

**Status:** Working architecture and governance specification  
**Version:** 0.2  
**Date:** 2026-09-05

Valopankki is a private, multi-tenant media library and licensing marketplace for verified parishes and approved church organisations. Approved contributors can offer photographs and other media free of charge or for payment. Parish employees can acquire licensed media into their organisation's internal library, but an asset may be used only when its licence, rights authority, depicted-person permissions, safeguarding restrictions, intended context, and AI disclosure allow the specific use.

These documents describe the current product and architectural plan. They are not legal advice or a certification of compliance. Controller responsibilities, lawful bases, special-category processing, children's rules, employment rights, accounting, taxation, retention periods, and final consent wording require review by the appropriate DPO, legal, safeguarding, employment, and finance specialists.

## Documents

1. [Product and boundaries](01-product-and-boundaries.md)
2. [Data model](02-data-model.md)
3. [Consent and clearance](03-consent-and-clearance.md)
4. [Rights and licensing](04-rights-and-licensing.md)
5. [Security and data regions](05-security-and-data-regions.md)
6. [Payments and reconciliation](06-payments-and-reconciliation.md)
7. [Decisions and open questions](07-decisions-and-open-questions.md)

Architecture Decision Records belong in `docs/adr/`. The documents in this set describe the current resulting design; ADRs explain why durable choices were made.

## Canonical principles

- The marketplace is not publicly browsable.
- Authentication alone is insufficient; tenant membership, role, participant approval, and asset visibility are required.
- Consent is not a property of an asset.
- Copyright ownership, rights authority, licence, depicted-person permission, and publication clearance are separate.
- One canonical asset may have many tenant library entries and licence grants.
- An asset never receives a universal "approved" status.
- Clearance applies to one asset variant and one proposed use.
- Automatic person bounds are suggestions; automatic face-to-name linking is prohibited by default.
- Valopankki does not infer employee rights from employment, working time, device ownership, or event attendance.
- Valopankki records payment obligations and exports them; parishes execute payments through their normal financial systems.
- AI provenance is operation-specific and required disclosure must follow exports and publications.
- Ordinary deletion is primary; selective cryptographic erasure protects encrypted residual copies.
- New publication or delivery fails closed when current clearance cannot be established.

## Document ownership

Suggested owners:

- Product and boundaries: product owner
- Data model: technical lead
- Consent and clearance: DPO plus technical lead
- Rights and licensing: legal or copyright owner plus product owner
- Security and data regions: security architect
- Payments and reconciliation: finance owner plus technical lead
- Decisions and open questions: architecture owner

Updates should identify whether they change implementation detail, product policy, or an architectural decision. Architecturally consequential changes should receive an ADR.

## Primary references

- GDPR: <https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng>
- EDPB consent guidance: <https://www.edpb.europa.eu/documents/guideline/guidelines-052020-on-consent-under-regulation-2016679_en>
- EDPB privacy by design guidance: <https://www.edpb.europa.eu/sites/default/files/files/file1/edpb_guidelines_201904_dataprotection_by_design_and_by_default_v2.0_en.pdf>
- Finnish Data Protection Ombudsman, consent: <https://tietosuoja.fi/en/consent-of-the-data-subject>
- Finnish Data Protection Ombudsman, special categories: <https://tietosuoja.fi/en/processing-of-special-categories-of-personal-data>
- Finnish Data Protection Ombudsman, DPIAs: <https://tietosuoja.fi/en/impact-assessments>
- Copyright information: <https://tekijanoikeus.fi/>
- PostgreSQL Row-Level Security: <https://www.postgresql.org/docs/current/ddl-rowsecurity.html>
- EU AI transparency guidance: <https://digital-strategy.ec.europa.eu/en/policies/guidelines-ai-transparency-obligations>
