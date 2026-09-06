# ADR 0004: Separate Rights, Consent, Licence, and Clearance

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/03-consent-and-clearance.md`, `docs/04-rights-and-licensing.md`, ADR 0003
- Supersedes:
- Superseded by:

## Context

Media use combines several different questions: who owns or controls the copyright, whether a depicted person has authorised relevant processing, what a buyer acquired, and whether a particular publication is currently permissible. Treating these as one state produces false conclusions and makes disputes difficult to resolve.

## Decision drivers

- Preserve independent evidence and state.
- Prevent one permission from expanding another.
- Support different retention and dispute rules.
- Make publication decisions explicit.

## Considered options

### Single approved flag

Pros: minimal data model. Cons: cannot distinguish rights, consent, licence, or use conditions and encourages unsafe assumptions.

### Licence treated as complete clearance

Pros: simple marketplace workflow. Cons: a copyright licence cannot grant a depicted person's permissions or resolve safeguarding and contextual publication restrictions.

### Separate domain models

Pros: each concern has its own evidence and lifecycle. Cons: requires explicit reconciliation at clearance time.

## Decision

Valopankki models four independent concerns:

1. **Copyright and rights authority** — evidence that a party may store, use, share, or license the media.
2. **Depicted-person processing permission** — documented consent or another applicable permission for specified processing.
3. **Marketplace licence** — contractual permission acquired by a tenant, including price, scope, availability, and restrictions.
4. **Publication clearance** — a current decision for a specific variant and proposed use.

Photographer ownership does not prove depicted-person permission. Depicted-person consent does not prove copyright ownership. A free asset still requires a licence grant, and free licensing does not mean unrestricted use.

A licence cannot expand the scope of consent. Acquisition does not automatically authorise publication.

Each concern has independent evidence, states, retention, dispute handling, and review. Refusal or withdrawal does not mutate copyright ownership, and a copyright dispute does not rewrite consent records.

## Consequences

### Positive

- Disputes can be isolated to the relevant domain.
- Rights and privacy evidence remain comprehensible.
- Free and paid licensing can use the same rights model without implying unrestricted use.
- Clearance can combine the independent facts at the point of use.

### Negative

- More domain objects and state transitions are required.
- Clearance logic must reconcile several sources.
- Users need clear UI explanations of why an asset is unavailable for a particular use.

### Risks and mitigations

**Permission conflation:** prohibit universal approval flags and test each boundary.

**Stale state:** use expiring clearance and explicit invalidation events.

**Dispute corruption:** make consent and rights records independently auditable and append-only where appropriate.

## Compliance and security impact

Separation supports privacy, copyright, safeguarding, and contractual controls. It is not a legal conclusion about which lawful basis or licence applies in a particular case.

## Implementation constraints

- Do not use a single field to represent all four concerns.
- A free licence is still a licence and does not mean unrestricted use.
- Licence scope must never enlarge consent scope.
- Publication requires use-specific clearance.
- Refusal, withdrawal, and rights disputes remain independently traceable.

## Validation

Test mismatched copyright and consent states, free versus paid licences, expired licences, withdrawn consent, rights disputes, and attempted publication after acquisition without clearance.

## Revisit conditions

Reconsider if the product abandons licensing, no longer handles identifiable media, or adopts a contractual framework that materially changes these domain boundaries.
