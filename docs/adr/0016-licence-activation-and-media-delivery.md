# ADR 0016: Licence Activation and Media Delivery

- Status: Proposed
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: Parish procurement/finance stakeholders, DPO, legal, and relevant product owners
- Related documents: ADR 0002, ADR 0009, ADR 0012
- Supersedes:
- Superseded by:

## Context

A buyer may acquire a free or paid licence, but the point at which the buyer receives the media can affect seller protection, parish procurement, withdrawal handling, and operational risk. Payment export is not payment, and payment is not itself publication clearance.

The platform therefore needs an explicit decision about when a valid licence becomes deliverable.

## Decision drivers

- Protect sellers from unauthorised distribution.
- Fit parish procurement practices.
- Support free licences.
- Handle failed or rejected payments.
- Keep licence activation separate from publication clearance.
- Make withdrawal and dispute behavior explicit.

## Considered options

### Delivery after authorised purchase approval

Pros: practical for parish workflows and works for free licences; the parish has explicitly approved acquisition. Cons: paid purchases may be delivered before the external payment is completed.

### Delivery after payment export

Pros: stronger linkage to finance processing. Cons: export is not payment and may be delayed or rejected; it can also create awkward treatment for free licences.

### Delivery after reconciled payment

Pros: strongest seller-payment protection. Cons: introduces administrative delay and may be impractical for routine parish purchases.

## Decision

**Proposed:** evaluate delivery after authorised parish purchase approval as the initial practical model, while keeping the final activation rule open until procurement, finance, and rights workflows are reviewed.

The final rule must explicitly cover:

- paid and free licences;
- exclusive sales;
- cancellation;
- failed or rejected payments;
- withdrawal after a valid purchase;
- rights or consent disputes discovered before delivery;
- seller protection;
- administrative delays.

Licence activation must never be treated as publication clearance. A buyer may receive an asset while still being prohibited from a proposed public use.

## Consequences

### Positive

- The purchase workflow can remain usable without requiring payment-system integration.
- Free licences have a clear path.
- Delivery and publication remain separate decisions.

### Negative

- If delivery precedes payment reconciliation, seller-payment risk remains.
- The final policy may need different rules for free, paid, and exclusive licences.

### Risks and mitigations

**Non-payment after delivery:** define cancellation, collection, and licence-status rules before production.

**Premature disclosure:** deliver only to authorised buyer members and record the delivery.

**Withdrawal after delivery:** use ADR 0012's downstream revocation workflow.

**Rights dispute:** block new delivery when current clearance or rights authority cannot be established.

## Compliance and security impact

This decision affects contractual, copyright, procurement, finance, and privacy workflows. It is not a legal or tax determination.

## Implementation constraints

- Delivery state is distinct from payment state.
- Delivery does not grant publication authority.
- Free and paid licences must remain distinguishable.
- Exclusive licences require explicit scope and availability handling.
- Withdrawal and rights disputes can affect future delivery.

## Validation

Model and test free purchase, paid purchase, export failure, rejected payment, reconciled payment, cancellation, exclusive purchase, withdrawal before delivery, and rights dispute before delivery. Obtain stakeholder approval for the final activation rule.

## Revisit conditions

Revisit when parish procurement policy, finance integration, seller requirements, or payment integration changes.
