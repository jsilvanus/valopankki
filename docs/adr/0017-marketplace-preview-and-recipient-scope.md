# ADR 0017: Marketplace Preview and Recipient Scope

- Status: Proposed
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: DPO, legal, safeguarding, and marketplace stakeholders
- Related documents: `docs/01-product-and-boundaries.md`, `docs/03-consent-and-clearance.md`, ADR 0001, ADR 0003, ADR 0014
- Supersedes:
- Superseded by:

## Context

Marketplace previews are controlled disclosures before a buyer acquires an asset. The platform needs to decide whether a person's permission can name individual parishes, a defined class of verified participating organisations, or another recipient scope. Preview permission must also remain distinct from later public publication.

A changing marketplace participant group can materially change the disclosure context, especially where media depicts identifiable people or sensitive religious circumstances.

## Decision drivers

- Keep marketplace browsing private.
- Make recipient scope explicit.
- Avoid unnecessarily naming every parish in every consent interaction.
- Prevent a marketplace permission from becoming public-publication permission.
- Reassess materially changed recipient groups.

## Considered options

### Name every parish individually

Pros: precise recipient list. Cons: cumbersome administration and difficult to maintain as participating tenants change.

### Permit all verified participating parishes as one recipient class

Pros: scalable and potentially understandable to users if properly defined and communicated. Cons: requires careful definition, governance, and review of changes to the class.

### Separate marketplace preview permission from publication permission

Pros: preserves the different disclosure purposes and audiences. Cons: requires additional permission/consent design.

## Decision

**Proposed:** design marketplace preview scope as an explicit recipient class or tenant list, while keeping it separate from later publication permission. The final consent wording and recipient model require DPO and legal review.

The review must resolve:

- whether consent names every parish or a defined class of verified participating parishes;
- whether consent can define all verified participating parishes as a recipient class;
- separate consent scopes for marketplace preview and later publication;
- whether different dioceses or church organisations need separate recipient groups;
- preview duration and resolution;
- whether sellers can restrict preview access to named tenants;
- re-consent or review when the marketplace participant group changes materially.

Protected previews should be limited in resolution and duration as appropriate to the risk. Seller restrictions must be enforceable before a preview is disclosed.

A preview is never itself public publication authority.

## Consequences

### Positive

- Preview disclosure is explicit and bounded.
- Recipient management can scale without turning the marketplace public.
- Publication remains a separate use requiring its own clearance.

### Negative

- Recipient-class wording needs careful governance.
- Changes to participant classes may trigger review or re-consent.
- Preview access needs additional policy and technical enforcement.

### Risks and mitigations

**Recipient expansion:** version recipient classes and require review when their scope materially changes.

**Preview leakage:** use authenticated access, short-lived delivery, and protected storage.

**Consent conflation:** keep preview and publication purposes separate in the permission model.

**Seller restriction bypass:** evaluate seller restrictions during preview authorisation, not after delivery.

## Compliance and security impact

This ADR requires DPO and legal review of recipient scope, consent wording, lawful basis, and organisational roles. It does not establish a legally sufficient consent formulation.

## Implementation constraints

- Marketplace previews are private disclosures.
- Preview scope is explicit and enforceable.
- Preview permission does not authorise public publication.
- Seller tenant restrictions are enforced before disclosure.
- Recipient-class changes are versioned and reviewable.
- Preview access is separately auditable.

## Validation

Test named-tenant restrictions, recipient classes, inactive/revoked tenants, different organisational groups, preview expiry, resolution restrictions, and attempts to use preview permission for publication. Obtain DPO/legal review of final recipient and consent wording.

## Revisit conditions

Revisit when the participating-tenant population changes materially, the platform adds new organisation classes, or preview and publication purposes are combined or otherwise redesigned.
