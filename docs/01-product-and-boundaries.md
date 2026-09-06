# Product and boundaries

## 1. Product definition

Valopankki combines two related capabilities:

1. A private marketplace in which approved contributors offer media free of charge or for payment to verified parishes and approved church organisations.
2. A tenant-specific media library in which parish employees organise internally uploaded, commissioned, shared, free, and purchased media.

The marketplace is not available to the general public. A public user may later see a cleared derivative only after a parish separately publishes it through an authorised public channel.

## 2. Participants

### Contributors

Approved photographers, employees, contractors, and rights holders may:

- upload media;
- state authorship and rights authority;
- complete depicted-person and sensitivity workflows;
- declare AI generation or manipulation;
- create free or paid listings;
- limit listings to named tenants or approved tenant groups;
- define licence duration, channels, purposes, attribution, editing, price, availability, and exclusivity.

### Buyers

Authorised parish users may:

- browse listings made visible to their tenant;
- view protected previews;
- obtain free licences;
- request and approve paid acquisitions;
- add acquired assets to their tenant library;
- request use-specific clearance;
- download only a cleared derivative;
- record or integrate publication.

### General public

The public cannot:

- browse listings or marketplace search results;
- view protected previews;
- see consent or clearance information;
- see marketplace prices or availability;
- search depicted people or events;
- download originals or marketplace derivatives.

## 3. Access conditions

Marketplace access requires all applicable conditions:

```text
authenticated user
AND active account
AND active tenant
AND active tenant membership
AND verified marketplace participant
AND appropriate role
AND applicable listing visibility
```

A tenant-specific hostname supplies branding and initial tenant resolution. It must not be used as the sole security boundary. Server-side authorisation must derive the actual tenant context from verified domain configuration, authentication, and active membership.

## 4. Distinct lifecycle actions

These actions are intentionally separate:

```text
upload
review
list
preview
acquire
add to library
propose use
clear
create derivative
deliver
publish
unpublish
withdraw
archive
delete
```

Acquisition means that a tenant has obtained a contractual licence. It does not mean every publication is permitted.

## 5. Visibility classes

```text
private_owner_only
selected_tenants
tenant_group
all_verified_parish_buyers
```

A future public-preview mode should not be implemented without a new privacy and product decision.

Each visibility grant defines:

- eligible audience;
- preview type;
- validity period;
- permitted metadata;
- whether download is disabled;
- watermark policy;
- access logging requirement.

## 6. Protected previews

Protected previews should ordinarily be:

- authenticated;
- lower resolution than delivery media;
- watermarked where appropriate;
- delivered through expiring signed URLs;
- stripped of unnecessary EXIF and exact location data;
- visible only to the listing audience;
- logged proportionately;
- included explicitly in depicted-person permission and clearance design.

Marketplace preview is a distinct use from internal parish storage or public publication.

## 7. Tenant media library

A tenant library can contain:

- parish employee uploads;
- parish-commissioned work;
- externally licensed work;
- free marketplace acquisitions;
- paid marketplace acquisitions;
- media shared by another authorised tenant;
- restricted archival media.

A library entry stores tenant-specific title, tags, collections, notes, status, and acquisition source. It references the canonical asset rather than duplicating ownership.

## 8. User-facing clearance experience

Ordinary parish users should see simple operational states:

```text
Ready to use
Ready with conditions
Approval required
Not permitted for this use
Licence expired
Consent expired or withdrawn
Internal only
AI-generated or materially altered
```

Recommended workflow:

```text
Search library
  -> choose asset
  -> declare purpose, channel, audience, date and caption
  -> evaluate licence, consent, context, safeguarding and AI rules
  -> create or select cleared derivative
  -> download or publish with required conditions
  -> record publication
```

## 9. Out of scope for the initial release

- public marketplace browsing;
- consumer purchases;
- Valopankki custody or transfer of funds;
- facial recognition or cross-tenant identity search;
- emotion recognition or biometric categorisation;
- AI training using uploaded media or consent data;
- synthetic reuse of a real person's likeness;
- automated legal determination of employee ownership;
- universal asset approval independent of intended use.

## 10. Success criteria

Valopankki succeeds when:

- parish workers can find usable media without interpreting raw legal records;
- contributors can offer free and paid media with clear rights terms;
- sensitive identity and consent data remain segregated;
- each public use is traceable to current clearance;
- withdrawals propagate to known deliveries and publications;
- purchased assets enter the acquiring parish's library without exposing other tenants' data;
- payment obligations can be exported and reconciled without Valopankki executing payments.
