# ADR 0001: Private Multi-Tenant Parish Platform

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/01-product-and-boundaries.md`
- Supersedes:
- Superseded by:

## Context

Valopankki is a media library and licensing marketplace for verified parishes and approved church organisations. Its media may contain identifiable people, religious-context information, and commercially relevant rights information. A public marketplace would expose material before the organisation has established that the preview and intended use are authorised.

The platform also needs to support several independent tenants without allowing one tenant to browse or retrieve another tenant's protected data.

## Decision drivers

- Private-by-default marketplace access.
- Strong tenant isolation.
- Verified organisational participation.
- Role-based authorisation in addition to authentication.
- Tenant-specific branding and discovery.
- Controlled disclosure of previews.
- Public publication only through a separately authorised publishing workflow.

## Considered options

### Public marketplace

Pros: simple discovery and broad reach. Cons: exposes protected previews and metadata, weakens privacy and safeguarding controls, and makes pre-publication clearance difficult to enforce.

### One private platform without tenant isolation

Pros: simple implementation. Cons: a single authorisation mistake could disclose another organisation's assets or business data.

### Separate installation for every parish

Pros: strong physical separation. Cons: costly operations, upgrades, monitoring, and integration management; it also makes a shared marketplace unnecessarily difficult.

### Shared multi-tenant private platform

Pros: centralised controls, shared marketplace infrastructure, tenant-specific isolation, and efficient operations. Cons: requires explicit tenant isolation and careful authorisation.

## Decision

Valopankki is a **private, authenticated, multi-tenant marketplace and media library** for verified parishes, approved church organisations, authorised employees, and approved contributors.

Authentication alone is insufficient. Access requires an active tenant, active membership, approved marketplace participation, an appropriate role, and applicable asset visibility.

Tenant-specific hostnames provide branding and initial tenant discovery. The hostname is not the security boundary. Server-side membership and authorisation, PostgreSQL RLS where applicable, object-storage controls, and audit controls establish the actual security boundaries.

The public cannot browse marketplace assets or protected marketplace previews. A protected marketplace preview is a controlled disclosure to authorised participants and is subject to the same access principles as other protected data.

Public exposure occurs only through a separate parish publication workflow after use-specific clearance. Acquiring or listing an asset does not itself make it public.

Marketplace search results must not expose subject identities, consent evidence, contact information, or sensitive metadata. Search results expose only information necessary for an authorised marketplace decision.

## Consequences

### Positive

- Privacy and safeguarding controls can be enforced before publication.
- Tenants can share marketplace infrastructure without sharing protected data.
- Tenant-specific hostnames support organisational identity without becoming an authorisation mechanism.
- Public publication has a clear boundary from marketplace browsing.

### Negative

- Authentication, membership, role, tenant, and asset visibility must all be evaluated.
- Cross-tenant marketplace features require explicit recipient and licensing rules.
- More operational and testing complexity exists than in a public catalogue.

### Risks and mitigations

**Cross-tenant disclosure:** enforce server-side membership checks, RLS, object-storage authorisation, and automated isolation tests.

**Preview leakage:** use short-lived authorised access to protected previews and avoid public object URLs.

**Hostname confusion:** resolve verified domains for discovery only; never use the hostname as proof of authorisation.

**Accidental public publication:** require a separate proposed-use and clearance workflow.

## Compliance and security impact

This architecture is intended to support privacy, copyright, safeguarding, and tenant-isolation requirements. It is not a certification of legal compliance. Final lawful bases, controller roles, retention, safeguarding rules, and publication requirements require appropriate review.

## Implementation constraints

- Marketplace listings and previews are private by default.
- Browser-supplied tenant identifiers are never trusted as authorisation.
- Tenant membership and role must be checked for protected operations.
- Public publication is a separate operation from marketplace access.
- Search must not index or expose protected subject PII or consent evidence.
- Object storage must enforce access independently of database controls.

## Validation

Test unauthorised, inactive-member, wrong-tenant, wrong-role, revoked-preview, and public-publication paths. Test both API access and direct object access. Verify that marketplace search cannot return protected metadata from another tenant.

## Revisit conditions

Reconsider if Valopankki becomes publicly browsable, supports materially different tenant classes, changes its publication model, or adopts a deployment model requiring stronger physical isolation.
