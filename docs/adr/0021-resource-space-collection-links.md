# ADR 0021: ResourceSpace Connections and Collection Links

- Status: Proposed
- Date: 2026-12-12
- Decision owners: Valopankki project
- Reviewers: Security, privacy, infrastructure

## Decision

Valopankki will integrate multiple external ResourceSpace systems as tenant-scoped connection records.

Administrators may select a public, API-key, or username/password connection, browse collections through server-side APIs, and link a remote collection to a Valopankki collection.

Each link has a `snapshot` or `live` mode:

- Snapshot links import assets and variants into Valopankki storage.
- Live links contain no local assets and proxy remote search and downloads.

Live-link collections are exclusive: they cannot contain local or snapshot assets.

## Security

Credentials are encrypted with an application-managed AES-GCM key. Password authentication also stores an independent scrypt verifier. Session keys are ephemeral and never persisted.

Browser clients never receive upstream credentials. ResourceSpace URLs are server-controlled and SSRF-protected.

All connection and link rows are tenant-scoped and covered by PostgreSQL RLS.
