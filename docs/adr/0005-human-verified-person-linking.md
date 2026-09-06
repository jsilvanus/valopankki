# ADR 0005: Human-Verified Person Linking

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/02-data-model.md`, `docs/03-consent-and-clearance.md`, ADR 0004
- Supersedes:
- Superseded by:

## Context

Automatic person detection can help reviewers locate faces, people, or voices in media, but automatic identity matching is especially sensitive and can create false identity relationships. In a church-media system, an incorrect identity can also expose religious-context information or create safeguarding harm.

## Decision drivers

- Use automation for bounded assistance, not identity decisions.
- Require human verification of identity relationships.
- Preserve review evidence and rejected proposals.
- Avoid reusable biometric identity infrastructure by default.

## Considered options

### Fully manual bounds

Pros: strongest human control. Cons: slower and less scalable for large media collections.

### Automatic bounds with manual review

Pros: useful automation while retaining human control. Cons: still requires review tooling and careful handling of sensitive detections.

### Automatic facial recognition

Pros: fast identity matching. Cons: high privacy and security risk, creates reusable biometric infrastructure, and can produce consequential false matches.

## Decision

Automated systems may propose person, face, or voice bounds but **may not automatically identify or link them to named people**.

The workflow is:

1. An automated system proposes bounds.
2. A photographer or authorised reviewer confirms, corrects, rejects, or adds bounds.
3. A photographer may make an unverified identity claim.
4. The subject, representative, or authorised reviewer verifies the relationship.
5. The complete relevant scene is shown during identity and consent review, not only a face crop.

Normalised geometry is stored for rectangles, polygons, masks, and appropriate media time ranges. Rejected detections and review decisions remain auditable for a defined retention period.

By default Valopankki does not provide reusable facial embeddings, automatic face-to-name matching, cross-tenant face search, public-profile searching to establish identity, emotion recognition, biometric categorisation, or inference of religion, ethnicity, health, vulnerability, or comparable sensitive traits from appearance.

A crop does not automatically prove anonymity. Clothing, role, tattoos, location, caption, voice, and context can still identify a person.

High-sensitivity assets require additional human review according to the safeguarding and privacy policy established for the deployment.

## Consequences

### Positive

- Avoids a general-purpose biometric identity database.
- Makes identity relationships explainable and reviewable.
- Allows useful detection automation without granting it identity authority.

### Negative

- Human review remains necessary.
- Large collections may require substantial review capacity.
- Detection metadata itself needs access controls and retention rules.

### Risks and mitigations

**False identity:** require subject/representative or authorised human confirmation.

**Biometric creep:** prohibit reusable embeddings and cross-tenant face search by default.

**False anonymity:** review the complete scene and contextual identifiers.

**Sensitive media exposure:** restrict detection and review data to authorised roles and audit access.

## Compliance and security impact

The decision reduces the architectural use of biometric identification and limits automated inference. It is intended to support privacy and safeguarding requirements and is not a determination of whether any specific processing is lawful.

## Implementation constraints

- Detection is not identity verification.
- Automated detection cannot create a verified person relationship.
- No automatic face-to-name matching is enabled by default.
- No cross-tenant biometric search is enabled by default.
- Human review decisions are retained with audit metadata.
- Consent review must use enough context to assess recognisability and circumstances.

## Validation

Test false-positive detections, corrected bounds, rejected detections, unverified claims, verified claims, disputed identities, context-based recognisability, and cross-tenant access attempts. Verify that automated processing cannot create a verified identity link.

## Revisit conditions

Reconsider only through a separate architecture, privacy, security, and governance review if a specific lawful and operational need for biometric processing is established.
