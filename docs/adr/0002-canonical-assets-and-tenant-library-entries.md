# ADR 0002: Canonical Assets and Tenant Library Entries

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/01-product-and-boundaries.md`, `docs/02-data-model.md`, ADR 0001
- Supersedes:
- Superseded by:

## Context

A media asset may be offered to several parishes while remaining subject to one underlying rights history. Copying the original into every tenant would create competing ownership records and make withdrawal, disputes, provenance, and licence state difficult to reconcile.

At the same time, each acquiring parish needs its own collections, local metadata, licence relationship, intended uses, and publication history.

## Decision drivers

- Preserve canonical provenance and rights authority.
- Support non-exclusive multi-tenant licensing.
- Keep buyer-specific library state separate.
- Propagate relevant withdrawals and disputes.
- Avoid exposing raw subject PII or consent evidence to buyers.
- Allow authorised derivatives without exposing originals unnecessarily.

## Considered options

### Physical copy per tenant

Pros: simple local ownership model. Cons: duplicates media and metadata, fragments provenance, and complicates propagation of rights and consent changes.

### One shared canonical asset

Pros: preserves provenance and avoids duplicate originals. Cons: requires explicit tenant-specific library and licence models.

### Ownership transfer on purchase

Pros: familiar for some commerce models. Cons: unsuitable for a marketplace where one asset may be licensed to multiple parishes and where publication authority remains use-specific.

## Decision

Valopankki keeps **one canonical asset** and creates tenant-specific library entries, licence grants, proposed uses, and publication records.

The canonical asset remains associated with its owner tenant and rights authority. A parish acquiring an asset does not become the owner of the canonical original merely by acquiring a licence.

One asset may be licensed to several parishes unless an applicable exclusivity or availability restriction prevents it.

Each parish has its own library metadata, collections, licence relationship, intended uses, and publication history. Buyer-created derivatives are asset variants that reference the canonical source and governing licence. A derivative owned or created by a buyer remains linked to the source so that applicable rights and clearance constraints can be evaluated.

Consent withdrawal and rights disputes can propagate from the canonical asset and person relationships to affected library entries, licences, proposed uses, and publication records.

Buyers do not receive raw consent evidence, identity documents, or subject PII merely because they acquire an asset. Delivery may instead provide an authorised derivative or scoped download.

## Consequences

### Positive

- Provenance remains coherent.
- Multi-parish licensing is natural.
- Buyer metadata remains tenant-specific.
- Withdrawal and dispute propagation has a canonical source.
- Original objects can remain protected while derivatives are delivered.

### Negative

- Queries must distinguish canonical asset state from tenant library state.
- Rights and clearance propagation requires background processing and auditability.
- A buyer cannot assume that possession of a file equals unrestricted rights.

### Risks and mitigations

**Stale buyer state:** use explicit licence, proposed-use, clearance, and publication records and recheck affected state.

**Original leakage:** use authorised object delivery and separate storage/access policies for originals and derivatives.

**Broken provenance:** require variants to retain a source reference and transformation manifest.

## Compliance and security impact

Separating canonical rights from tenant-specific use helps preserve purpose limitation, privacy boundaries, copyright evidence, and controlled disclosure. It does not by itself determine lawful bases, contractual ownership, or publication rights; those require appropriate review and evidence.

## Implementation constraints

- Do not create buyer ownership of the canonical asset merely on purchase.
- Every tenant library entry must identify its tenant context.
- Licence grants are distinct from publication clearance.
- Variants retain source and licence provenance.
- Raw consent evidence and subject PII are not delivered to buyers by default.
- Withdrawal and rights disputes must be able to identify affected tenants and uses.

## Validation

Test one canonical asset licensed to multiple tenants, an exclusive licence, buyer-created variants, withdrawal propagation, rights disputes, and attempted cross-tenant access. Verify that deleting or restricting one tenant's library entry does not alter another tenant's unrelated metadata.

## Revisit conditions

Reconsider if the product changes to outright asset sales, transfers copyright ownership, requires tenant-specific canonical originals, or adopts a storage model where physical duplication is itself a contractual requirement.
