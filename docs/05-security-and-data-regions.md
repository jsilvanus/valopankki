# Security and data regions

## 1. Security objective

Valopankki must prevent an ordinary catalogue, tenant, or support compromise from automatically exposing subject identities, consent evidence, banking data, or other tenants' media. Controls are layered by purpose, sensitivity, tenant, service, and retention.

## 2. Seven logical data regions

### Region 1: Platform identity and tenancy

Purpose:

- authentication;
- tenant domains;
- memberships;
- roles;
- marketplace participant approval.

Must not contain subject consent, guardian evidence, raw media, or banking data.

### Region 2: Media catalogue and parish libraries

Purpose:

- media upload and review;
- canonical assets;
- protected previews;
- derivatives;
- tenant collections;
- delivery and publication references.

Contains pseudonymous appearance references but not legal subject names or contact details.

### Region 3: Rights and marketplace

Purpose:

- authorship and rights authority;
- employee and contributor licences;
- listings, audiences, prices, licences, attribution, and disputes.

Buying tenants see operational licence data, not employment contracts or unnecessary rights evidence.

### Region 4: Subject identity and consent vault

Purpose:

- subject identification;
- contacts;
- representatives;
- consent, refusal, withdrawal, and subject requests.

This is the most sensitive relational region and requires a strong physical or equivalent boundary.

### Region 5: Finance and payment export

Purpose:

- payees;
- payment destinations;
- photographer and fee obligations;
- exports;
- reconciliation;
- accounting references.

Finance does not receive depicted-person identity or consent evidence.

### Region 6: Audit and compliance

Purpose:

- tamper-evident access and state events;
- policy versions;
- clearance decisions;
- erasure certificates;
- review and incident references.

Logs use opaque IDs and minimised metadata.

### Region 7: Analytics and search

Purpose:

- authorised asset search;
- service performance;
- aggregate product and operational metrics.

Search and analytics must not contain legal subject names, contact points, guardian data, raw consent, bank details, face embeddings, or inferred sensitive traits.

## 3. Recommended deployment

```text
PostgreSQL: valopankki_core
  iam
  catalogue
  marketplace
  clearance
  compliance references

PostgreSQL: valopankki_vault
  identity
  consent
  subject_requests

PostgreSQL: valopankki_finance
  payables
  payment_export
  reconciliation

Separate infrastructure
  media object storage
  consent evidence storage
  search index
  analytics store
  KMS or HSM
  restricted audit storage
```

If three databases are initially impractical, preserve the same service interfaces and database roles so regions can move later. Separate schemas alone are not treated as complete isolation.

## 4. Cross-region communication

Use opaque references and bounded assertions:

```text
ConsentCompatibilityAssertion
RightsAuthorityAssertion
LicenceValidityAssertion
ClearanceAssertion
PaymentReconciliationAssertion
```

An assertion contains:

- subject object reference;
- decision;
- exact scope;
- issuer;
- issue time;
- expiry;
- policy version;
- integrity signature.

The catalogue asks the vault whether a proposed use is covered. It does not obtain the subject's name or consent document.

## 5. PostgreSQL RLS

RLS is used inside applicable regions as defence in depth.

Required controls:

```sql
ALTER TABLE protected_table ENABLE ROW LEVEL SECURITY;
ALTER TABLE protected_table FORCE ROW LEVEL SECURITY;
```

Transaction-local context:

```sql
BEGIN;
SELECT set_config('app.user_id', :user_id, true);
SELECT set_config('app.tenant_id', :tenant_id, true);
SELECT set_config('app.request_id', :request_id, true);
-- authorised queries
COMMIT;
```

Rules:

1. Application roles do not own protected tables.
2. Application roles are not superusers and do not have `BYPASSRLS`.
3. Server code validates domain, authentication, and active membership before setting tenant context.
4. Client-provided tenant IDs are not trusted.
5. Missing context means deny.
6. Use command-specific policies and `WITH CHECK` where appropriate.
7. Test using production-equivalent roles.
8. Review `pg_policies` during deployment validation.
9. Test views, joins, functions, background jobs, exports, and support tools.
10. Object storage needs separate authorisation.

## 6. Database and service roles

Suggested separation:

```text
migration_owner
core_app
vault_service
finance_service
clearance_service
audit_writer
read_only_operational_support
break_glass_operator
```

No shared general-purpose role should access all three databases. Break-glass access must be time-limited, justified, approved where possible, and audited.

## 7. Encryption and key hierarchy

Use envelope encryption:

```text
KMS or HSM master key
  -> wraps purpose-specific KEK
      -> wraps record or object DEK
          -> encrypts payload
```

Candidate erasure domains:

- person identity;
- contact information;
- consent evidence;
- representative evidence;
- invitation data;
- withdrawal correspondence;
- payment destination;
- tax identity;
- asset object where appropriate.

Keys must be purpose-specific enough to permit selective destruction without harming unrelated subjects or obligations.

## 8. Selective crypto-shredding

Primary erasure actions:

1. delete active rows or replace them with permitted tombstones;
2. delete files, previews, caches, and search documents;
3. revoke links and access tokens;
4. instruct processors;
5. destroy the applicable key when retention permits;
6. allow inaccessible encrypted backups to expire;
7. retain a non-identifying erasure certificate.

Do not encrypt a group image only under one person's key. The asset has an asset key; each person's identity and evidence use person or case-specific domains.

Key destruction is not sufficient if plaintext survives in logs, exports, caches, administrator downloads, or processor systems.

## 9. Object storage classes

```text
upload-quarantine
media-originals
marketplace-previews
approved-derivatives
publication-copies
consent-evidence
rights-evidence
finance-exports
withdrawal-hold
```

Controls:

- separate access policies;
- malware and format validation;
- short-lived signed URLs;
- no direct public originals;
- unnecessary EXIF removal;
- object hashes;
- lifecycle rules;
- download logging proportionate to risk;
- required AI disclosure and provenance preserved.

## 10. Access matrix

### Ordinary parish employee

May access:

- own tenant library;
- listings offered to tenant;
- protected preview;
- simple clearance result;
- approved derivative.

May not access:

- raw consent evidence;
- subject contact data;
- bank details;
- other tenants' libraries.

### Media administrator

Additionally:

- local review and collections;
- rights declaration summaries;
- listing management;
- publication history.

### Privacy administrator

May access assigned identity, consent, withdrawal, and evidence cases under recorded purpose. Does not gain general finance access.

### Finance user

May access payees, destinations, obligations, exports, and reconciliation. Does not gain consent-vault access.

### Contributor

May access own assets, listings, acquisition summaries, and own payable status. Sees consent workflow completion states, not unnecessary subject contact or correspondence.

### Platform support

Metadata only by default. Elevated access requires a case, purpose, time limit, and audit event.

## 11. Logging

Logs must not include:

- names of depicted people;
- email or phone values;
- consent answers;
- guardian documents;
- bank accounts;
- religious-event details when opaque codes suffice;
- signed URLs or invitation secrets;
- decrypted evidence.

High-risk audit events include:

- vault reads;
- evidence opening;
- bank-destination changes;
- original downloads;
- clearance overrides;
- high-sensitivity approvals;
- withdrawal actions;
- role changes;
- bulk export;
- AI provenance change;
- break-glass access.

## 12. Search and analytics

Search may index:

- authorised title and tags;
- non-sensitive descriptions;
- public contributor display name;
- price and licensing facets;
- AI disclosure class;
- tenant-visible availability.

Analytics should use aggregate or pseudonymous events. Detailed security trails belong in the restricted audit region, not general analytics.

## 13. Backup and recovery

- encrypted backups;
- separated credentials;
- documented retention;
- restore tests;
- process for reapplying deletions after restoration;
- restricted ability to mount old backups;
- no routine analytics from backups;
- key-lifecycle alignment with retention and crypto-shredding.

## 14. Threat cases to test

- tenant ID manipulation;
- signed URL reuse;
- cross-tenant object access;
- application role bypassing RLS;
- search index leaking hidden assets;
- contributor dismissing detected persons;
- support access to vault data;
- bank-destination takeover;
- payment export duplication;
- consent withdrawal during scheduled publication;
- required AI disclosure stripped from derivative;
- restored backup reviving erased data;
- plaintext PII emitted to logs.
