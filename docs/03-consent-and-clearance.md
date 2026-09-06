# Consent and clearance

## 1. Purpose

This document defines how Valopankki identifies depicted people, records lawful processing authority and consent, handles religious context, manages refusals and withdrawals, and decides whether a specific media variant may be used for a specific purpose.

Consent is one possible legal basis, not a substitute for analysing every processing activity. The final Article 6 basis and Article 9 condition for each activity require DPO and legal approval.

## 2. Separate concepts

```text
Person identity
Appearance in media
Processing authorisation
Consent evidence
Licence compatibility
Safeguarding decision
Publication clearance
```

A consent record does not itself make an asset publishable. Clearance combines current information from all relevant domains.

## 3. Religious context

Religion and philosophical belief require heightened protection. Sensitivity may arise from the combination of media and context:

```text
portrait + confirmation-school caption
neutral group + parish event collection
person + worship location
person + funeral or diaconal context
```

Suggested context taxonomy:

```text
none_or_neutral
general_parish_communications
identifiable_participation_in_parish_activity
worship_or_sacramental_context
confirmation_or_religious_education
pastoral_care_or_diaconal_context
funeral_bereavement_or_memorial
interfaith_or_conversion_context
```

Pastoral, diaconal, funeral, conversion, and comparable vulnerable contexts are blocked by default and require specialised review.

## 4. Person-bound workflow

### Automated assistance

Automation may propose:

- face or person bounds;
- voice time ranges;
- missed-person warnings;
- likely visibility after cropping;
- likely insufficiency of a blur.

Automation must not propose or establish a named identity.

### Human review

The photographer or authorised reviewer can:

- confirm, resize, move, add, or reject a bound;
- mark someone incidental;
- mark someone not recognisable;
- mark identity unknown;
- invite the subject or representative;
- escalate uncertainty.

A rejected detection remains auditable for a defined period. A contributor cannot silently dismiss a person merely to make the asset marketable.

### Identity link

```text
appearance detected
  -> person identity claimed
  -> subject or representative invited
  -> identity confirmed, denied, disputed or left unknown
```

When confirming identity or consent, the subject should see the complete relevant scene, not only a face crop.

## 5. Children and representatives

Guardian or representative action must reference verified authority. Record separately:

- subject;
- acting representative;
- authority type;
- authority evidence and validity;
- child assent or objection;
- age band at the time;
- review decision.

A child's objection triggers safeguarding review. The precise legal and church-policy age rules remain a proposed ADR matter until formally approved.

## 6. Consent properties

Where consent is used, it must be represented as:

- freely given;
- specific;
- informed;
- affirmative and unambiguous;
- explicit when used for special-category processing;
- demonstrable;
- as easy to withdraw as to grant.

Do not use:

- silence;
- inactivity;
- preselected boxes;
- one vague "all parish uses" choice;
- consent bundled into unrelated terms;
- a single permanent approval covering future unknown purposes.

## 7. Consent scope

A scope can define:

- asset or narrowly described collection;
- controller;
- recipient or recipient class;
- marketplace preview;
- purpose;
- religious context;
- channel;
- audience;
- geography;
- duration;
- paid advertising;
- editing permissions;
- AI permissions.

Suggested purpose taxonomy:

```text
marketplace_preview_to_verified_parishes
specific_event_reporting
parish_website_editorial
parish_social_media
printed_parish_magazine
worship_or_devotional_material
event_promotion
fundraising
recruitment_or_volunteering
confirmation_school_communication
diocesan_or_national_church_communication
third_party_press_distribution
commercial_paid_advertising
```

Suggested channels:

```text
internal_library
protected_marketplace
controlled_email
parish_website
printed_publication
physical_premises
social_media_organic
social_media_paid
broadcast
press_distribution
third_party_website
archive
```

## 8. Immutable evidence

A consent evidence payload preserves:

- controller identity;
- acting person's verified reference;
- represented person and authority, when applicable;
- exact notice and form versions;
- exact questions and answers;
- covered assets or collection;
- purposes, contexts, channels, audience, recipients, geography, and period;
- editing and AI choices;
- capture method and time;
- verification method;
- proof of affirmative choices;
- withdrawal instructions presented.

Never edit an issued consent in place. Corrections, expiry, restriction, withdrawal, and supersession create new events.

## 9. Marketplace preview permission

Protected marketplace preview is a separate processing purpose. It is not public publication, but it can expose an identifiable person to users in multiple parish organisations.

The consent model must support:

- selected named tenants;
- a clearly defined tenant group;
- all verified participating parishes, if approved wording permits;
- preview resolution and duration;
- separate downstream-publication choices.

The exact permissible recipient grouping remains subject to DPO approval.

## 10. Proposed use

Before publication or delivery, the parish declares:

```text
asset and variant
publishing controller
purpose
religious context
channel
audience
geography
publication start and end
caption or meaningful context
editing operations
AI operations
```

The system should not rely on a user's interpretation of an old clearance badge.

## 11. Clearance calculation

Allow only when:

1. A valid licence permits the intended use.
2. Rights authority covers the listing and delivery.
3. Every identifiable, non-incidental person in the selected variant is evaluated.
4. A matching processing authorisation exists.
5. Required explicit religious-context consent exists when applicable.
6. Representative authority was valid when required.
7. No refusal, withdrawal, expiry, restriction, dispute, or safeguarding block applies.
8. Controller, recipient, purpose, context, channel, audience, geography, duration, editing, and AI operations match.
9. AI provenance and disclosure requirements are satisfied.
10. Required manual review is complete.

Decision values:

```text
allow
allow_with_conditions
deny
manual_review
```

## 12. Multi-person example

```text
Person A: website and print allowed
Person B: print only
Person C: no permission
```

For website use:

```text
Original
  -> C cropped out
  -> B remains recognisable
  -> B lacks website scope
  -> deny
```

A different variant:

```text
Original
  -> C cropped out
  -> B blurred and human-verified as anonymised
  -> A remains recognisable
  -> A has matching website scope
  -> allow with recorded conditions
```

The result applies only to that variant and proposed use.

## 13. Withdrawal

Withdrawal is a workflow, not a Boolean.

```text
request received
  -> identity checked proportionately
  -> applicable scope determined
  -> consent event appended
  -> clearances invalidated
  -> future uses blocked
  -> deliveries and publications located
  -> propagation jobs created
  -> completion and exceptions documented
```

Actions may include:

- cancel scheduled publication;
- unpublish a controlled online copy;
- replace with a redacted derivative;
- stop future delivery;
- notify an authorised recipient;
- document that already distributed print copies cannot practically be recalled.

Withdrawal from consent-based publication does not automatically erase all minimal compliance evidence. Residual retention needs a separate purpose, access restriction, and approved period.

## 14. Manual-review triggers

- child or uncertain age;
- unknown recognisable person;
- disputed identity or guardianship;
- pastoral, diaconal, funeral, burial, conversion, or vulnerable context;
- close-up worship or sacramental context;
- paid advertising;
- press distribution;
- material AI alteration;
- face or body modification;
- uncertain crop or anonymisation;
- subject objection;
- consent scope depending on a broad recipient class;
- withdrawal propagation failure;
- mismatch between detected persons and contributor declarations.

## 15. Fail-closed behavior

New delivery or publication is denied when:

- the consent or clearance service is unavailable;
- a required assertion is missing or expired;
- a person remains unassessed;
- a block or dispute is unresolved;
- required AI disclosure cannot be produced;
- current licence validity cannot be established.

Emergency override must be rare, purpose-bound, time-limited, authorised, and audited. It cannot invent missing legal permission.

## 16. Validation tests

- multiple subjects with different scopes;
- refusal by one group member;
- partial withdrawal by channel;
- guardian authority expiry;
- child objection;
- person-record merge;
- new context or controller;
- crop removes one person but not another;
- blur remains identifying through clothing or caption;
- consent expires before scheduled publication;
- withdrawal after download and before publication;
- protected marketplace preview allowed but social publication denied;
- clearance service outage.
