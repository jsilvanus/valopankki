# Rights and licensing

## 1. Purpose

This document defines authorship, copyright and photographic rights, employee-created media, contributor licences, marketplace authority, licence grants, attribution, editing, exclusivity, revenue beneficiary, and rights disputes.

Rights authority is separate from depicted-person processing permission.

## 2. Default photographer rule

Valopankki uses the following operational presumption:

> The natural person who took a photograph is treated as its photographer and initial rights holder unless documented information establishes otherwise.

Valopankki does not determine rights from:

- employment status;
- working time or lack of working-time boundaries;
- use of a parish or personal device;
- presence at a parish event;
- upload through a parish account;
- the photograph's relevance to parish activity.

Those facts may be evidence in a legal assessment, but are not automated ownership rules.

## 3. Employee-created media

### Assigned photography

A documented standing duty, event assignment, commission, employment clause, or media policy may grant the parish defined rights.

The authority must state whether it covers:

- internal parish library;
- own-parish public communications;
- inter-parish sharing;
- free marketplace licensing;
- paid marketplace licensing;
- sublicensing;
- editing;
- AI operations;
- attribution;
- payment beneficiary.

### Incidental photography

For a spiritual worker or other employee whose duties do not normally include photography:

```text
employee treated as photographer
parish marketplace authority not assumed
explicit uploader licence required
```

This is particularly important where there is no ordinary working-time boundary.

### Private photography

A privately created image follows the ordinary contributor workflow. Employment is not the source of authority.

## 4. Upload rights-source choices

```text
Created by me under an express photography assignment
Created by me incidentally in connection with work
Created by me privately
Commissioned by the parish under a written agreement
Created by another party who authorised this upload
Obtained under an external licence
Public domain or another verified legal source
```

The selected source determines required evidence and review. It does not bypass depicted-person consent.

## 5. Uploader licence

Prefer a limited licence rather than a complete copyright assignment unless an assignment is genuinely required.

Possible scopes:

```text
store in employing parish library
use in employing parish communications
share with named parishes
offer free to verified parishes
offer for payment to verified parishes
create ordinary crops and technical derivatives
perform specified material or AI modifications
```

A licence should define:

- exclusive or non-exclusive;
- controllers and licensees;
- purposes and channels;
- sublicensing;
- territory;
- duration;
- permitted derivatives;
- attribution;
- integrity restrictions;
- AI processing;
- compensation and beneficiary;
- effects of employment ending;
- dispute and suspension process.

## 6. Marketplace authority

A listing is blocked unless rights authority covers its mode:

```text
free listing requires free_marketplace authority
paid listing requires paid_marketplace authority
inter-parish sharing requires inter_parish_sharing authority
```

Own-parish communication authority does not imply marketplace authority.

## 7. Free and paid licences

Use one licence model.

For a free licence:

```text
price_amount = 0.00
```

Free does not mean:

- public domain;
- unrestricted use;
- no attribution;
- no depicted-person controls;
- eternal use;
- transfer of ownership.

Both free and paid acquisitions produce a licence grant and tenant library entry.

## 8. Availability and exclusivity

Supported modes:

```text
non_exclusive
exclusive
limited_quantity
direct_assignment
```

Exclusivity may be limited by:

- tenant;
- region;
- channel;
- campaign category;
- organisation group;
- time period.

Purchase and licence grant creation must occur in one transaction. Lock the listing before checking availability. Use database constraints and transactional locking; RLS is not a concurrency mechanism.

## 9. Authorship, seller, and beneficiary

These can be different parties:

```text
photographer
author or related-right holder
copyright owner
seller or licensor
employing parish
payment beneficiary
```

Do not derive payment beneficiary from authorship or employment.

For paid employee listings, require employer review where the photo:

- originates from a parish event;
- depends on confidential or privileged access;
- uses parish resources materially;
- depicts children or vulnerable persons;
- may create a conflict of interest;
- could reasonably be understood as produced in an official parish role.

## 10. Attribution and integrity

Record:

```text
AttributionRequirement
- photographer name
- organisation name
- no visible credit by specific agreement
- credit when practicable
- required text
- placement constraints
```

Record permitted changes separately:

```text
ordinary crop
technical colour adjustment
text overlay
privacy blur
object removal
background replacement
material composite
face or body alteration
generative extension
```

Material AI changes require both sufficient rights authority and compatible depicted-person permission.

## 11. Licence acquisition

```text
listing selected
  -> licence terms and intended buyer validated
  -> purchase approved or free acquisition accepted
  -> listing availability rechecked under lock
  -> terms snapshot created
  -> licence grant created
  -> tenant library entry created
  -> payment obligation created if applicable
```

Media delivery timing is configurable pending the dedicated ADR. Delivery must always require current clearance.

## 12. Rights disputes

A rights dispute can:

- pause a listing;
- prevent new licences;
- suspend new delivery;
- trigger review of existing licensees;
- require buyer notification;
- initiate takedown or replacement assessment.

Do not rewrite historical licence or consent records. Record events and outcomes.

Suggested states:

```text
reported
triaged
evidence_requested
listing_suspended
resolved_for_rights_holder
resolved_for_challenger
inconclusive
legal_hold
```

## 13. Employment-media policy

Each participating parish should define:

1. expressly assigned photography;
2. incidental employee photography;
3. private media;
4. own-parish use;
5. inter-parish distribution;
6. free and paid listings;
7. compensation beneficiary;
8. attribution;
9. permitted editing and AI operations;
10. storage after employment ends;
11. voluntary licence withdrawal or termination;
12. subject-consent responsibilities;
13. conflict-of-interest review;
14. disputes and takedown.

Policy acceptance may simplify routine uploads, but a policy cannot grant rights it does not validly obtain.

## 14. Validation tests

- employee upload without photography assignment;
- assigned communications photographer;
- private photo uploaded through work account;
- free listing allowed but paid listing denied;
- own-parish use allowed but inter-parish sharing denied;
- photographer differs from seller;
- employing parish is beneficiary;
- licence terms allow crop but prohibit background replacement;
- simultaneous exclusive purchase attempts;
- rights dispute after acquisition;
- employment ends after valid licence grants.
