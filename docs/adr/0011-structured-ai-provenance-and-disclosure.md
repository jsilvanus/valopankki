# ADR 0011: Structured AI Provenance and Disclosure

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/02-data-model.md`, `docs/07-decisions-and-open-questions.md`, ADR 0005
- Supersedes:
- Superseded by:

## Context

AI may be used for technical assistance, detection, editing, or generation. A single `is_ai` flag cannot distinguish these operations or preserve the provenance needed for later publication and review.

AI-modified media can also be mistaken for documentary material unless its provenance and disclosure requirements survive derivatives and export.

## Decision drivers

- Record AI involvement operation by operation.
- Preserve provenance across variants.
- Distinguish assistive processing from material manipulation and generation.
- Require human review where appropriate.
- Prevent generated material from being presented as documentary evidence without disclosure.

## Considered options

### No AI metadata

Pros: minimal implementation. Cons: provenance and disclosure requirements become impossible to enforce reliably.

### One AI Boolean

Pros: simple. Cons: loses operation, materiality, provider, version, source, and disclosure information.

### Structured operation-level provenance

Pros: precise, extensible, and auditable. Cons: requires a provenance model and export integration.

## Decision

Record AI involvement operation by operation and distinguish:

- no AI declared;
- assistive or technical AI;
- material AI manipulation;
- fully or predominantly generated content.

For each relevant operation record provider, system, version, operation, materiality, source asset, date, human review, machine-readable marking, and disclosure requirement. Asset variants inherit and extend provenance rather than resetting it.

Person-bound detection is analysis, not automatic identity recognition. Material manipulation requires compatible editing authority and depicted-person permission where applicable.

Generated media must not be presented as documentary evidence of a real parish event without appropriate disclosure. Required disclosure must survive export and publication through machine-readable provenance and, where required, visible disclosure.

Synthetic likeness reuse is prohibited by default. AI training using uploaded assets, subject identities, or consent evidence is prohibited by default.

Future exceptions require a new DPIA, appropriate legal review, new notice and permission analysis, governance approval, and architectural review.

## Consequences

### Positive

- AI history remains inspectable.
- Publication systems can enforce disclosure rules.
- Derivative provenance remains connected to the source.
- Technical AI use can be distinguished from material generation.

### Negative

- Provenance records increase model and storage complexity.
- Every AI-capable pipeline must preserve metadata.
- External export formats may not preserve all provenance automatically.

### Risks and mitigations

**Lost provenance:** make provenance part of variant creation and delivery contracts.

**Misleading publication:** block or flag publication when required disclosure is absent.

**Unapproved training:** prohibit training use by default and restrict credentials/data access.

**Identity inference:** keep detection separate from identity verification.

## Compliance and security impact

The architecture is intended to support privacy, provenance, transparency, and emerging AI governance requirements. It is not a statement that a particular implementation is legally compliant.

## Implementation constraints

- `is_ai` alone is insufficient.
- Provenance is operation-level and inherited by derivatives.
- Person detection is not identity verification.
- Synthetic likeness reuse is prohibited by default.
- AI training on Valopankki content or consent evidence is prohibited by default.
- Generated media requires appropriate disclosure before documentary-like publication.
- Machine-readable provenance and visible disclosure must both be supported where required.

## Validation

Test technical AI processing, material edits, generated assets, derivative chains, missing provenance, export/import, publication disclosure, and prohibited training access. Verify that provenance cannot be silently removed by ordinary variant creation.

## Revisit conditions

Reconsider when AI governance requirements, provider capabilities, or a specific approved AI use case changes materially. New training or synthetic-likeness use requires a separate review rather than a local configuration change.
