# Clearance check contract (stub, v0)

Status: stub. Every well-formed asset answers `green`. The GDPR vault integration is not built yet. Source of truth: `packages/api/src/clearance-contract.ts` and `packages/api/src/routes/clearance.ts`. Keep this file in sync with them.

Base path: `/api/v1/clearance`. Auth: Tunnus bearer token, minimum `viewer` on `all` (same as other read routes). A dedicated Pi client scope comes later.

## Asset IDs

- Form: `<tenantSlug>-<uuid>`, for example `riihimaki-3f2a9c10-1b2c-4d5e-8f90-a1b2c3d4e5f6`.
- The tenant slug is always in front. An ID for another tenant is rejected with 422.
- An ID that is not in this form is rejected with 422 `INVALID_ASSET_ID`, and the response lists the invalid IDs.

## Canva name

- A copy-paste name for Canva. It is a hash, never a readable title.
- Form: `<tenantSlug>-<first 12 hex chars of SHA-256(assetId)>`, for example `riihimaki-9c1e0ab2f47d`.
- The name is derived from the ID, so any client can compute it. `POST /check` also returns it.

## GET /formats

Lists the usage formats a clearance check can cover. The list is provisional.

Response `200`:

```json
{ "formats": [ { "code": "print", "name": "Painettu" }, … ] }
```

Codes: `print`, `newspaper`, `magazine`, `leaflet`, `poster`, `web_own`, `social_own`, `social_other`, `info_screen`.

## POST /check

Body: only asset IDs. Format is not sent yet.

```json
{ "assetIds": ["riihimaki-3f2a9c10-1b2c-4d5e-8f90-a1b2c3d4e5f6"] }
```

- 1 to 200 IDs. Any other field is rejected.

Response `200`:

```json
{
  "stub": true,
  "checkedAt": "2026-12-15T08:00:00.000Z",
  "results": [
    { "assetId": "riihimaki-3f2a…", "status": "green", "canvaName": "riihimaki-9c1e0ab2f47d" }
  ]
}
```

- `status` is `green` for every asset in this stub. Later it can also be `withdrawn`, `expired`, `unknown` or `denied`.
- `stub: true` means the answer is not a real rights check. Clients must not treat it as one after the vault is connected.

Errors: `401` no or bad token; `422 INVALID_ASSET_ID` for a bad or foreign ID.

## Not in this contract yet

- Vault webhooks and evaluate calls (ADR 0019). Withdrawal handling.
- Per-format results. The check answers per asset only.
- Caching. The Pi keeps a 24 h cache of answers (decided by Juha, 2026-12-14).
