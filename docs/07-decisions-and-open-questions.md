# Decisions and open questions

## 1. Purpose

This document summarises current product and architecture decisions and identifies matters that remain unresolved. Durable architectural decisions should also be recorded under `docs/adr/`.

Accepted means adopted by the project design. It does not mean legal compliance has been certified.

## 2. Accepted design decisions

### D-001: Private parish-only marketplace

Valopankki is a private, authenticated marketplace and media library for verified parishes and approved church organisations. There is no public marketplace browsing.

### D-002: Canonical asset with tenant library entries

One canonical asset can support multiple listings, licence grants, tenant library entries, derivatives, proposed uses, and publications.

### D-003: Use-specific clearance

Clearance applies to one variant, controller, purpose, religious context, channel, audience, geography, period, caption context, editing plan, and AI operation set.

### D-004: Separate authority domains

Copyright and rights authority, depicted-person permission, marketplace licence, and publication clearance remain independent.

### D-005: Human-verified person linking

Automatic bounds may assist review. Automatic face-to-name linking, reusable facial embeddings, and cross-tenant face search are prohibited by default.

### D-006: Seven purpose-based data regions

The system separates identity and tenancy, media and libraries, rights and marketplace, subject identity and consent, finance and payment export, audit and compliance, and analytics and search.

### D-007: Stronger physical boundaries

Subject identity and consent, finance, and media object storage receive separate physical or equivalent high-assurance boundaries.

### D-008: PostgreSQL RLS

RLS provides tenant isolation within relevant databases, supplemented by service boundaries, roles, privileges, encryption, constraints, and storage authorisation.

### D-009: Selective cryptographic erasure

Ordinary deletion is primary. Key destruction protects eligible encrypted residual copies. Shared group media is not tied solely to one depicted person's key.

### D-010: External parish payment execution

Valopankki records and exports obligations. Each parish executes payments through its normal financial system and reconciles results.

### D-011: Employee rights are not inferred

Employment, working time, device ownership, and event attendance do not automatically establish marketplace rights. Express assignments and explicit licences establish scope.

### D-012: Free and paid licences share one model

A free acquisition still produces licence terms and a licence grant. Free never means unrestricted.

### D-013: Structured AI provenance

AI involvement is recorded by operation and materiality. Required disclosure follows derivatives and publications.

### D-014: Fail closed

New delivery and publication are denied if current permission and clearance cannot be established.

### D-015: Protected marketplace preview is a distinct use

Preview to verified parish buyers is not public publication and is not the same as own-parish internal storage. It receives its own audience and permission handling.

### D-016: Payment and clearance states remain independent

Approval, export, transfer, payment, reconciliation, licence activation, delivery, and publication are separate states.

## 3. Proposed ADRs and required reviews

### Controller and processor allocation

Resolve:

- controller for canonical media and consent evidence;
- platform role in marketplace preview;
- seller and buyer roles;
- data-subject request allocation;
- withdrawal propagation responsibilities;
- incident notification;
- processor and subprocessor contracts.

Owners: DPO, legal, product.

### Lawful basis and Article 9 strategy

Resolve per processing activity:

- Article 6 basis;
- Article 9 condition;
- when explicit consent is required;
- internal parish processing versus protected marketplace preview versus public publication;
- minimal refusal and withdrawal retention;
- incidental persons and public events.

Owners: DPO and legal.

### Children, representatives, and assent

Resolve:

- age bands and required authority;
- guardian verification;
- child assent and objection;
- disputed guardianship;
- age transition;
- high-risk child content;
- marketplace restrictions.

Owners: DPO, safeguarding, legal.

### Licence activation and delivery

Choose:

- delivery after authorised purchase approval;
- delivery after payment export;
- delivery after reconciled payment.

Owners: product, finance, legal.

### Marketplace recipient scope

Resolve whether consent can describe:

- named parishes;
- a diocese group;
- all verified participating parishes;
- separate marketplace preview and downstream publication scopes.

Owners: DPO, legal, product.

## 4. Additional open legal and policy questions

### Rights and employment

- exact scope of parish employment-media policies;
- employer approval for employee paid listings;
- payment beneficiary for assigned versus incidental photography;
- effect of employment ending;
- moral rights and attribution;
- conflict-of-interest rules for spiritual workers.

### Finance and taxation

- invoice or self-billing model;
- VAT;
- withholding;
- income classification;
- statutory reporting;
- foreign payees;
- Valopankki fee treatment;
- retention of payment and tax evidence.

### Retention and erasure

- consent evidence retention;
- refusal and withdrawal tombstones;
- rights dispute files;
- publication history;
- payment exports;
- audit logs;
- backup lifetime;
- legal holds;
- crypto-shredding delay and key-recovery windows.

### AI

- approved AI systems;
- deployment locations and vendor retention;
- machine-readable provenance format;
- visible label wording;
- treatment of captions and translations;
- prohibited-use enforcement;
- human-review requirements.

### Safeguarding

- media categories never eligible for marketplace listing;
- handling children and vulnerable adults;
- funeral, pastoral, diaconal, confirmation, and sacramental material;
- second-review requirements;
- emergency takedown authority.

## 5. Implementation backlog

### Governance first

- controller and processing-activity map;
- DPIA;
- records of processing activities;
- approved consent notices;
- employment-media policy model;
- retention schedule;
- safeguarding rules;
- finance and tax process.

### Technical foundation

- tenant and membership model;
- database roles and RLS test harness;
- object-storage authorisation;
- audit service;
- KMS hierarchy;
- vault and finance service boundaries.

### Media and marketplace

- quarantine upload;
- asset and derivative model;
- bounds review interface;
- rights declarations;
- listings and audiences;
- licence and exclusivity transaction logic;
- tenant library entries.

### Consent and clearance

- subject invitation;
- representative authority;
- immutable notices and evidence;
- proposed-use workflow;
- policy engine;
- manual-review queue;
- withdrawal propagation.

### Finance

- payee profile;
- destination verification;
- fee rules;
- obligations;
- maker-checker batch approval;
- tenant export adapters;
- reconciliation.

### AI provenance

- approved-system registry;
- operation-level provenance;
- disclosure renderer;
- export preservation;
- validation against prohibited uses.

## 6. Definition of architecture complete enough for implementation

Implementation should not begin for a sensitive workflow until:

- an ADR or document defines its boundary;
- data region and controller are known;
- minimum fields and retention class are known;
- access roles are defined;
- failure behavior is defined;
- audit events are defined;
- deletion and withdrawal effects are defined;
- tests cover cross-tenant and cross-region access;
- unresolved legal or safeguarding decisions are not being guessed by code.

## 7. Consistency checklist

Before merging a change, verify:

1. Marketplace remains private.
2. Licence does not imply publication clearance.
3. Consent is not attached as a universal asset property.
4. Employee rights are not inferred.
5. Face detection does not become identity recognition.
6. Valopankki does not execute payments.
7. Exported does not mean paid.
8. RLS is not the only security boundary.
9. Schemas are not described as physical isolation.
10. Crypto-shredding does not replace active deletion.
11. Shared media is not destroyed through one person's key.
12. AI provenance follows derivatives.
13. Generated media is not represented as documentary evidence.
14. Proposed legal decisions remain visibly proposed.
15. Subject PII does not enter catalogue search, general analytics, or finance exports.
