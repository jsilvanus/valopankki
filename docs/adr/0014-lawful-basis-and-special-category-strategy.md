# ADR 0014: Lawful Basis and Special-Category Strategy

- Status: Proposed
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: DPO and legal
- Related documents: `docs/03-consent-and-clearance.md`, `docs/07-decisions-and-open-questions.md`, ADR 0004, ADR 0013
- Supersedes:
- Superseded by:

## Context

Valopankki may process identifiable media and information whose context can reveal religious beliefs or other sensitive circumstances. The lawful basis under Article 6 and, where applicable, the Article 9 condition cannot safely be inferred from the fact that a photograph is uploaded or licensed.

Internal parish activity, protected marketplace preview, and public publication may have different purposes and legal analyses.

## Decision drivers

- Map lawful basis to actual processing purpose.
- Distinguish ordinary personal data from special-category processing.
- Preserve explicit consent where it is the selected legal condition.
- Avoid bundling unrelated purposes.
- Retain refusal and withdrawal evidence only as justified.

## Considered options

### One lawful basis for the whole platform

Pros: simple documentation. Cons: ignores different purposes, controllers, and contexts.

### Consent for every processing activity

Pros: clear user interaction in some cases. Cons: consent may not be the appropriate basis for every activity and cannot be assumed freely given in all organisational relationships.

### Activity-specific legal analysis

Pros: reflects actual purposes and conditions. Cons: requires a documented processing map and periodic review.

## Decision

**Proposed:** establish the Article 6 basis and, where applicable, Article 9 condition separately for each material processing activity.

The review must resolve:

- Article 6 basis for each processing activity;
- Article 9 condition for religious-context data;
- when explicit consent is required;
- whether internal parish activity and public publication use different bases;
- basis for protected marketplace previews;
- basis for retaining minimal refusal and withdrawal evidence;
- compatibility rules for new purposes;
- treatment of incidental background persons and public events.

The data model must not assume that an asset has one universal lawful basis. Consent records remain evidence of a person's decision for specified processing; they are not an asset property.

## Consequences

### Positive

- Processing purposes can be assessed independently.
- Consent is not incorrectly used as a universal mechanism.
- Changes in purpose can trigger explicit reassessment.

### Negative

- The processing register and consent model become more detailed.
- Product workflows may differ by context.
- Legal review is needed before production decisions are finalised.

### Risks and mitigations

**Basis drift:** maintain a processing-activity register tied to system features.

**Purpose expansion:** require compatibility review before adding new uses.

**Over-collection:** retain only information necessary to demonstrate the selected basis and permission.

## Compliance and security impact

This ADR is intentionally unresolved and requires DPO and legal review. It must not be represented as a GDPR or other legal compliance determination.

## Implementation constraints

- No universal lawful-basis flag may be attached to an asset.
- Consent must be purpose-specific where relied upon.
- Article 6 and Article 9 analyses are documented separately.
- New purposes require compatibility and legal review before activation.
- Refusal and withdrawal evidence is access-restricted.

## Validation

Create a processing-activity matrix covering marketplace preview, library access, publication, consent administration, rights management, finance, analytics, and support. Record the proposed Article 6 and Article 9 analysis and obtain DPO/legal review.

## Revisit conditions

Revisit when processing purposes, controllers, recipient classes, publication channels, or applicable legal guidance changes.
