# ADR 0010: Employee-Created Media Rights Are Not Inferred

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/04-rights-and-licensing.md`, ADR 0004
- Supersedes:
- Superseded by:

## Context

An employee may photograph parish activity without photography being part of the employee's defined duties. Employment status, working time, equipment, or the upload route does not by itself establish the scope of copyright or authority to license a photograph through a marketplace.

This is particularly important for spiritual workers whose duties may not have ordinary working-time boundaries and whose work may include sensitive pastoral contexts.

## Decision drivers

- Do not infer rights from employment metadata.
- Distinguish authorship, rights holder, seller, employer, and payee.
- Require explicit marketplace authority.
- Keep internal parish use distinct from inter-parish licensing.
- Handle conflicts of interest and safeguarding appropriately.

## Considered options

### All work-related photographs owned by the parish

Pros: simple administration. Cons: may not reflect actual rights arrangements and cannot safely be inferred from employment alone.

### All photographs controlled only by the employee

Pros: simple attribution. Cons: may ignore documented assignments or employment policies that grant specified rights.

### Explicit scope-based rights authority

Pros: records the actual evidence and scope. Cons: requires an additional rights-authority workflow.

## Decision

Valopankki does not infer copyright ownership or marketplace authority from employment status, working time, lack of defined working hours, attendance at a parish event, use of parish equipment, use of a personal device, upload through a parish account, or the photograph being related to parish activity.

The rights model distinguishes:

1. **Expressly assigned photography:** a documented assignment or employment-media policy may grant specified rights.
2. **Incidental photography by an employee:** the employee is treated as the photographer and initial rights holder unless evidence establishes otherwise; an explicit uploader licence is required for marketplace licensing.
3. **Private photography:** the ordinary contributor-licence workflow applies.

Own-parish storage and communication are separate from inter-parish marketplace licensing. Free marketplace licensing and paid marketplace licensing are separate authorities. Marketplace rights must be explicit and should normally be limited and non-exclusive unless stronger rights are deliberately documented.

Record authorship, rights holder, seller, employing parish, and payment beneficiary independently. A paid marketplace listing by an employee may require employer review for conflicts of interest, confidential access, use of parish resources, safeguarding, or applicable employer policy.

Device ownership is evidentiary metadata only and does not determine copyright. Depicted-person consent remains separate from photographer rights.

## Consequences

### Positive

- Rights claims are based on evidence rather than assumptions.
- Employee and contributor workflows remain understandable.
- Internal use is not accidentally converted into marketplace authority.

### Negative

- Some uploads require explicit rights confirmation.
- Employer policies and assignments need to be represented or referenced.
- Conflict-of-interest review can add workflow steps.

### Risks and mitigations

**False employer ownership:** require documented rights authority.

**Unauthorised marketplace sale:** block listing until marketplace authority is established.

**Conflict of interest:** provide a review state for applicable employee listings.

**Pastoral/safeguarding leakage:** apply the same subject and use-specific controls regardless of photographer employment status.

## Compliance and security impact

This decision prevents employment metadata from being treated as a legal shortcut for copyright ownership or licensing authority. Employment, copyright, tax, and safeguarding outcomes depend on actual agreements, law, policy, and circumstances and require appropriate review.

## Implementation constraints

- Employment status never proves marketplace rights.
- Device ownership never proves copyright ownership.
- Uploader identity never proves rights authority.
- Authorship, rights holder, seller, employer, and payee are separate fields/models.
- Marketplace rights must be explicit.
- Depicted-person permission is independent of photographer rights.

## Validation

Test employee uploads with and without assignments, personal and parish devices, internal-only use, free listings, paid listings, conflicting rights claims, and employer-review requirements. Verify that no automatic rule grants marketplace authority solely from employment metadata.

## Revisit conditions

Reconsider if a reviewed employment-media policy establishes a standard rights assignment that can be represented explicitly and consistently in the rights model.
