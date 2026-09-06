# ADR 0007: PostgreSQL Row-Level Security for Tenant Isolation

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: ADR 001, ADR 0001, `docs/05-security-and-data-regions.md`
- Supersedes:
- Superseded by:

## Context

Valopankki uses shared infrastructure for multiple tenants. Application-level filters are necessary but are vulnerable to missed predicates, incorrect joins, background jobs, exports, and future code paths. PostgreSQL RLS provides an additional database-enforced boundary.

Connection pooling makes request context especially important: tenant context must not leak between requests.

## Decision drivers

- Defence-in-depth tenant isolation.
- Fail-closed behavior when tenant context is absent.
- Compatibility with pooled connections.
- Testability with production-equivalent roles.
- Separation of application and maintenance privileges.

## Considered options

### Application-only tenant filters

Pros: simple ORM usage. Cons: a missed predicate can disclose another tenant's rows.

### Database per tenant

Pros: strong isolation. Cons: substantial operational cost and poor fit for the shared marketplace model.

### Schema per tenant

Pros: visible separation. Cons: high migration/management cost and schemas are not a sufficient security boundary.

### Shared tables with RLS

Pros: centralised relational model with database-enforced row isolation. Cons: requires disciplined transaction context, roles, policies, and testing.

## Decision

Use PostgreSQL RLS as a **defence-in-depth tenant-isolation control** inside applicable data regions.

Tenant context is resolved server-side after authentication and membership validation. The server establishes transaction-local tenant, user, and request context. Browser-supplied tenant identifiers are never trusted as authorisation.

Protected tables use `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`. Application roles do not own protected tables. Application roles cannot be superusers and cannot have `BYPASSRLS`.

Missing tenant context results in denial. Separate `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies are used where appropriate rather than relying on one broad policy.

RLS tests use production-equivalent application roles and cover views, functions, background workers, exports, and joined queries. Deployment validation inspects the policy definitions and relevant privileges.

Object storage is protected separately. RLS does not replace service authorisation, database privileges, encryption, constraints, purpose limitation, or audit.

Migration, maintenance, and break-glass roles remain separate and are audited.

## Consequences

### Positive

- Accidental missing tenant predicates are less likely to become cross-tenant disclosures.
- Context errors fail closed.
- Tenant isolation is enforced close to the data.

### Negative

- RLS adds database-specific complexity.
- Connection pooling requires transaction-local context discipline.
- Prisma queries and raw SQL must be tested together.
- Maintenance workflows need carefully separated privileges.

### Risks and mitigations

**Context leakage:** set context only transaction-locally and test pooled connections.

**Privilege bypass:** prohibit superuser/BYPASSRLS application credentials and inspect grants.

**Policy gaps:** maintain policy tests and deployment inspection.

**Object leakage:** use independent object-storage authorisation and short-lived signed access.

## Compliance and security impact

RLS supports tenant isolation but is not the sole security boundary and does not establish legal compliance. Other controls include authentication, membership, authorisation, object-storage policy, encryption, auditing, and data minimisation.

## Implementation constraints

- No browser tenant ID is trusted without server-side membership validation.
- Tenant/user/request context is transaction-local.
- Protected tables use `ENABLE` and `FORCE ROW LEVEL SECURITY`.
- Application roles cannot bypass RLS.
- Missing context denies access.
- RLS policies are tested with production-equivalent roles.
- Object storage is independently protected.

## Validation

Automate cross-tenant SELECT/INSERT/UPDATE/DELETE tests, pooled-connection context tests, function/view tests, worker tests, export tests, and direct-object access tests. Inspect grants and RLS policies as part of deployment validation.

## Revisit conditions

Reconsider if a future architecture uses separate databases per tenant or another isolation model, while preserving equivalent or stronger controls.
