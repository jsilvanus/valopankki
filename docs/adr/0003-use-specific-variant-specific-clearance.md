# ADR 0003: Use-Specific and Variant-Specific Clearance

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/02-data-model.md`, `docs/03-consent-and-clearance.md`, ADR 0002
- Supersedes:
- Superseded by:

## Context

A media object can be suitable for one use and unsuitable for another. Cropping, blurring, editing, audience, channel, religious context, and publication duration can change the privacy, safeguarding, rights, or consent assessment. A permanent asset-level approval flag cannot represent these differences safely.

## Decision drivers

- Evaluate the actual intended use.
- Preserve variant-specific differences.
- Prevent stale approvals from authorising later use.
- Fail closed when required evidence is unavailable.
- Make clearance auditable and reproducible.

## Considered options

### One permanent approval flag

Pros: simple. Cons: collapses independent conditions and becomes unsafe when purpose, audience, channel, variant, or time changes.

### Asset-level status with manual interpretation

Pros: less implementation work. Cons: relies on humans to reconstruct conditions consistently and is difficult to audit or enforce automatically.

### Use-specific clearance

Pros: directly represents the decision being made and can be scoped, expiring, and invalidated. Cons: requires a richer model and repeated checks.

## Decision

Valopankki does not assign a universal “approved” or “consented” status to an asset. **Clearance is a decision for one asset variant and one proposed use.**

A proposed use includes at least:

- publishing controller;
- purpose;
- religious context;
- channel;
- audience;
- territory;
- publication period;
- caption or meaningful context;
- editing operations;
- AI operations.

A photograph may therefore be allowed for print and denied for social media. An original, crop, and blurred derivative may also produce different clearance results.

Clearance is checked during selection and immediately before delivery or publication. Long-lived publications require periodic rechecking according to their risk and policy. A clearance assertion is scoped, integrity-protected, and expiring.

If the clearance service or required evidence is unavailable, the system must not produce optimistic approval. The result is `allow`, `allow_with_conditions`, `deny`, or `manual_review`.

## Consequences

### Positive

- Publication decisions are explicit and auditable.
- Variant-specific editing can be evaluated safely.
- Withdrawals, disputes, and expiry can invalidate affected uses.
- Stale approvals are less likely to become hidden permanent permissions.

### Negative

- More records and decision logic are required.
- Users may need to review a proposed use again when its parameters change.
- Clearance services and cached assertions require careful lifecycle management.

### Risks and mitigations

**Stale assertion:** use short validity periods and immediate pre-delivery checks.

**Service outage:** fail closed and provide manual review where appropriate.

**Parameter drift:** bind assertions to all material proposed-use attributes and the exact variant.

**Ambiguous context:** require manual review rather than guessing.

## Compliance and security impact

Use-specific clearance supports separation of copyright, consent, licensing, safeguarding, and publication decisions. It is an architectural control intended to support compliance, not a legal determination that a particular use is lawful.

## Implementation constraints

- No universal asset-level approval or consent flag may authorise publication.
- Clearance must identify the exact variant and proposed use.
- Assertions must expire and be integrity-protected.
- Missing required evidence or unavailable clearance must never result in automatic approval.
- Changes to controller, purpose, context, channel, audience, territory, period, editing, or AI operations must trigger re-evaluation.

## Validation

Test differing decisions for print/social, internal/public, original/crop/blur, different audiences, expired assertions, changed captions, withdrawals, rights disputes, and clearance-service failures.

## Revisit conditions

Reconsider if publication policy becomes materially simpler, if an external rights engine becomes authoritative, or if legal/governance review establishes a different mandatory clearance model.
