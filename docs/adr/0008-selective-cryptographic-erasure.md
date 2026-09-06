# ADR 0008: Selective Cryptographic Erasure

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/02-data-model.md`, `docs/05-security-and-data-regions.md`, ADR 0006
- Supersedes:
- Superseded by:

## Context

Sensitive data may exist in databases, object storage, search indexes, exports, caches, replicas, logs, and backups. Ordinary deletion is the primary mechanism, but encrypted residual copies can remain subject to lifecycle constraints. Cryptographic erasure can provide an additional control for selected encrypted data domains.

A shared photograph can depict several people, so destroying one person's key must not destroy media needed for another person or a legitimate organisational purpose.

## Decision drivers

- Make ordinary deletion explicit and primary.
- Provide selective defence-in-depth for encrypted sensitive data.
- Support purpose-specific key destruction.
- Avoid destroying shared media because one identity is erased.
- Preserve records that must legitimately be retained.

## Considered options

### Ordinary deletion only

Pros: simple and familiar. Cons: encrypted residual copies may remain in controlled stores and backups until lifecycle expiry.

### Cryptographic erasure only

Pros: fast destruction of encrypted content. Cons: does not remove active rows, indexes, caches, exports, or plaintext copies and therefore cannot replace deletion.

### Deletion plus selective cryptographic erasure

Pros: combines normal lifecycle controls with key-based destruction for selected encrypted domains. Cons: requires key management, rotation, recovery policy, and erasure certificates.

## Decision

Use **ordinary deletion as the primary erasure operation**, with selective cryptographic erasure as defence-in-depth for sensitive encrypted residual copies.

Candidate erasure domains include person identity, contact information, consent evidence, representative evidence, invitation data, withdrawal correspondence, payment destination, tax identity, and asset media where appropriate.

Use envelope encryption with independently destroyable key domains. Do not encrypt a shared group photograph solely under one depicted person's key. Destroying a person identity key does not automatically destroy shared media.

Before key destruction, evaluate applicable legal, financial, tax, dispute, safeguarding, contractual, and other retention requirements. Financial records are not destroyed merely because an account is closed.

Key destruction produces a minimal, non-identifying erasure certificate. The process must also address active rows, files, caches, search indexes, exports, replicas, processors, thumbnails, logs, and plaintext copies. Backup copies may expire under a documented backup lifecycle if they remain unavailable to ordinary processing.

Legal holds are explicit, scoped, approved, and audited.

Key deletion alone must never be represented as proof that all erasure obligations have been satisfied.

## Consequences

### Positive

- Sensitive encrypted residuals can become unrecoverable when their retention basis ends.
- Erasure can be scoped by data purpose rather than destroying unrelated shared media.
- The system retains auditable evidence that a key domain was destroyed without retaining the erased plaintext.

### Negative

- Key management becomes security-critical infrastructure.
- Recovery and destruction operations require strong separation of duties.
- Erasure becomes a multi-system workflow rather than one database operation.

### Risks and mitigations

**Wrong-key destruction:** require scoped, authorised, audited operations and independent review for high-impact domains.

**Incomplete erasure:** track all copies and downstream stores explicitly.

**Shared-media destruction:** use independent media and identity key domains.

**Retention conflict:** enforce legal holds and retention decisions before key destruction.

## Compliance and security impact

Cryptographic erasure can support controlled deletion but does not itself establish compliance. Retention, erasure, financial, safeguarding, contractual, and legal requirements must be determined and reviewed separately.

## Implementation constraints

- Ordinary deletion remains the primary operation.
- Encryption keys are managed outside ordinary application data tables.
- Key domains must be independently destroyable where selective erasure is required.
- Shared media is not keyed solely to one depicted person.
- Legal holds block destructive operations within their scope.
- Erasure covers active and derived stores, not only primary database rows.
- A non-identifying erasure certificate is retained.

## Validation

Test person-data erasure without deleting shared media, consent-evidence destruction, legal holds, search-index removal, cache/export cleanup, backup lifecycle behavior, and recovery attempts after key destruction. Verify that ordinary application credentials cannot recover destroyed plaintext.

## Revisit conditions

Reconsider when a managed KMS/HSM changes capabilities, retention requirements change, or the system introduces new sensitive data classes requiring separate key domains.
