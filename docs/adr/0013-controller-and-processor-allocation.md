# ADR 0013: Controller and Processor Allocation

- Status: Proposed
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: DPO, legal, and relevant organisational stakeholders
- Related documents: `docs/05-security-and-data-regions.md`, `docs/07-decisions-and-open-questions.md`, ADR 0001, ADR 0006
- Supersedes:
- Superseded by:

## Context

Valopankki crosses organisational boundaries: contributors provide media, a platform operator provides shared services, and parishes may acquire and publish media. Different processing activities may therefore have different controller, joint-controller, or processor relationships.

Using one label for the entire platform could hide materially different decisions about purposes, means, instructions, data-subject requests, withdrawals, and incident responsibilities.

## Decision drivers

- Reflect actual purposes and decision-making.
- Assign responsibilities by processing activity.
- Avoid choosing controller/processor labels for convenience.
- Make contracts and operational responsibilities align.

## Considered options

### Platform operator is always the controller

Pros: simple central model. Cons: may not reflect who determines purposes and means for parish publication or contributor activities.

### Each parish is always the controller

Pros: familiar for parish-owned activity. Cons: may not reflect platform-level processing or contributor-side purposes.

### Activity-specific allocation

Pros: follows actual processing decisions and can represent independent or joint control where justified. Cons: requires detailed mapping and contracts.

## Decision

**Proposed:** determine controller, joint-controller, processor, and subprocessor roles separately for each material processing activity. The final allocation must follow actual processing decisions and contracts, not labels selected for convenience.

The review must cover at least:

- platform account and tenancy processing;
- contributor and seller activities;
- marketplace-preview processing;
- buying-parish library processing;
- publishing-parish processing;
- canonical consent evidence and retention;
- data-subject requests;
- withdrawal notifications and propagation;
- incident and breach responsibilities;
- processors and subprocessors.

The architecture should permit scoped service boundaries so that a party receives only the information required for its role.

## Consequences

### Positive

- Responsibility follows actual processing.
- Contracts can describe concrete activities.
- Cross-tenant data sharing can be limited to defined purposes.

### Negative

- The responsibility matrix is more complex.
- Different activities may require different contractual arrangements.
- Changes in processing purpose may require reassessment.

### Risks and mitigations

**Convenience labels:** require a processing-activity matrix before production.

**Responsibility gaps:** assign owner, request handling, retention, incident, and withdrawal responsibilities per activity.

**Contract/architecture mismatch:** review data flows and contracts together before material changes.

## Compliance and security impact

This ADR deliberately leaves legal allocation unresolved. The final decision requires DPO and legal review against actual purposes, means, contracts, and applicable law. No controller/processor conclusion is established by this Proposed ADR.

## Implementation constraints

- Do not implement a global controller assumption.
- Model processing activities explicitly enough to map responsibility.
- Do not expose raw consent-vault data merely because another party is involved in publication.
- Contracts and technical data flows must agree.

## Validation

Produce a processing-activity matrix, data-flow diagrams, contract mapping, data-subject-request responsibility matrix, withdrawal responsibility matrix, and processor/subprocessor inventory. Obtain documented review before treating the allocation as settled.

## Revisit conditions

Revisit whenever a new tenant class, marketplace flow, publication purpose, processor, or data-sharing arrangement is introduced.
