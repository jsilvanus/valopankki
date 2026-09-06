# ADR 0015: Children, Representatives, and Assent

- Status: Proposed
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: DPO, safeguarding, legal, and relevant organisational stakeholders
- Related documents: `docs/03-consent-and-clearance.md`, `docs/07-decisions-and-open-questions.md`, ADR 0005, ADR 0014
- Supersedes:
- Superseded by:

## Context

Children may appear in parish media in contexts ranging from ordinary public events to camps, confirmation education, pastoral care, funerals, and diaconal assistance. Authority to act for a child, the child's own views, and safeguarding considerations are not interchangeable.

The system therefore needs a workflow that can represent representative authority without treating it as automatic proof that every use is appropriate.

## Decision drivers

- Keep representative authority distinct from child identity and consent.
- Record child assent or objection separately.
- Handle disputed or shared authority safely.
- Support age transitions without silently changing historical records.
- Escalate safeguarding concerns.

## Considered options

### One guardian flag

Pros: simple. Cons: cannot represent authority scope, disputes, expiry, child views, or safeguarding concerns.

### Treat representative decision as sufficient for all uses

Pros: simple workflow. Cons: can ignore child objection, context, use-specific restrictions, and safeguarding.

### Explicit authority plus assent/objection workflow

Pros: represents the relevant relationships and decisions separately. Cons: requires additional review states and escalation handling.

## Decision

**Proposed:** represent age bands, representative authority, child assent, child objection, use-specific permission, and safeguarding review as separate concepts.

The review must resolve:

- age bands and any legally relevant thresholds;
- guardian verification;
- child assent;
- child objection;
- disputed or shared guardianship;
- representative-authority expiry;
- age transition when the child becomes able to act independently;
- safeguarding escalation;
- marketplace restrictions for children's media;
- high-risk contexts such as confirmation education, camps, pastoral care, funerals, and diaconal assistance.

The implementation must not hard-code an age or rule as legally final without reviewed authority. A child objection is recorded separately and may trigger safeguarding review even where representative authority is otherwise verified.

## Consequences

### Positive

- Authority and the child's own view remain distinct.
- Historical decisions can be preserved across age transitions.
- High-risk contexts receive explicit review rather than automatic marketplace exposure.

### Negative

- More human review and state management are required.
- Disputed authority can delay publication or delivery.
- Safeguarding staff need appropriate restricted access.

### Risks and mitigations

**Incorrect authority:** require evidence and verification status.

**Ignored child objection:** make objection a first-class event that can block or escalate use.

**Age transition errors:** preserve historical state and require a new decision where necessary.

**Sensitive context leakage:** restrict marketplace visibility and use-specific clearance.

## Compliance and security impact

This ADR requires DPO, safeguarding, and legal review. It is not a final statement of age thresholds, parental authority, lawful basis, or safeguarding law.

## Implementation constraints

- Representative authority is not the same as child identity or consent.
- Child assent and objection are separately recorded.
- Disputed authority blocks automatic approval.
- Age transitions do not silently rewrite historical evidence.
- High-risk child media requires additional review.
- No final legal age rule is hard-coded without reviewed authority.

## Validation

Test verified authority, expired authority, shared/disputed authority, child assent, child objection, age transition, safeguarding escalation, and marketplace restrictions. Obtain documented review of the final workflow before production use.

## Revisit conditions

Revisit when legal guidance, safeguarding policy, organisational practice, or the categories of child media handled by the platform change.
