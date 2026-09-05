# ADR 0012: Fail-Closed Publication and Delivery

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: ADR 0003, ADR 0005
- Supersedes:
- Superseded by:

## Context

Publication and delivery can expose media beyond the controlled marketplace. Clearance may expire or become invalid because of withdrawal, refusal, rights disputes, licence expiry, representative-authority changes, safeguarding restrictions, or changed use parameters. A temporary inability to establish current clearance must therefore not become permission by accident.

## Decision drivers

- Fail closed for new disclosure.
- Make invalidation and downstream effects traceable.
- Support controlled emergency overrides.
- Preserve evidence of already delivered media.

## Considered options

### Fail open

Pros: resilient availability. Cons: an outage or missing record can directly cause unauthorised disclosure.

### Stale cached approval

Pros: better availability. Cons: can continue authorising use after withdrawal, expiry, or dispute.

### Fail closed with expiring assertions

Pros: prioritises controlled disclosure and makes uncertainty explicit. Cons: outages can block legitimate publication and require manual review paths.

## Decision

Deny new delivery or publication whenever current clearance cannot be established.

Expired assertions cannot authorise use. Consent-service failure does not permit publication. Missing identity or consent information results in denial or manual review according to policy.

Withdrawal, refusal, rights dispute, licence expiry, representative-authority dispute, or safeguarding block invalidates affected clearance. Already delivered media remains traceable through delivery and publication records.

Withdrawal creates downstream actions such as unpublish, cancel, redact, replace, notify, or document an unavoidable print exception. Emergency overrides require a specifically authorised role, purpose, justification, expiry, and audit record.

Marketplace search may show that an asset exists only if preview access itself is currently authorised.

## Consequences

### Positive

- Uncertainty cannot silently become permission.
- Withdrawals and disputes can stop new disclosures.
- Emergency use is explicit and auditable.

### Negative

- Service outages may block legitimate publication.
- Clearance infrastructure becomes operationally important.
- Downstream publication systems must support revocation actions where technically possible.

### Risks and mitigations

**Availability impact:** provide manual review and operational monitoring without changing the default to allow.

**Stale cache:** use short-lived assertions and immediate checks for high-risk publication.

**Untracked downstream copies:** record deliveries and publication targets and define notification/unpublish procedures.

**Emergency misuse:** narrow roles, mandatory justification, expiry, and audit.

## Compliance and security impact

Fail-closed publication reduces accidental disclosure risk and supports withdrawal and safeguarding controls. It does not determine whether a particular use is legally authorised.

## Implementation constraints

- No missing or expired clearance can authorise new delivery.
- Clearance-service failure cannot produce optimistic approval.
- Withdrawal and refusal can invalidate affected clearance.
- Delivery and publication events are auditable.
- Emergency overrides are scoped and expiring.
- Marketplace preview access is independently authorised.

## Validation

Test expired assertions, service outages, missing consent, withdrawals, rights disputes, licence expiry, safeguarding blocks, already-delivered media, emergency overrides, and preview access after revocation.

## Revisit conditions

Reconsider if an external authoritative clearance service changes availability guarantees or if governance establishes a formally approved alternative for a narrowly defined emergency process.
