# Valopankki (Mediakirjasto)

Multi-tenant, rights-managed media library, parish brand kit repository, Canva content connector API, and MCP server for parishes in the Evangelical Lutheran Church of Finland (`riksunsrk`).

## Architecture & Workspace Packages

Monorepo managed with **pnpm** (`pnpm@10.15.0`, Node.js `>=22`):

- **`packages/api` (`@valopankki/api`)** — Fastify 5 + TypeScript backend serving the REST API, Canva API, Streamable HTTP MCP server, OIDC/session auth, Swagger/OpenAPI docs, Prometheus `/metrics`, and the built web frontend (with runtime `<base href>` injection from `DOMAIN_PATH`). Uses PostgreSQL 16 via Prisma 6 with transaction-scoped Row-Level Security (`withTenant` / `app.current_org_id`) and S3-compatible object storage (VersityGW).
- **`packages/web` (`@valopankki/web`)** — React 19 + Vite 7 + TypeScript SPA built with relative asset paths (`base: './'`) so a single build serves both root (`/`) and subpath deployments (e.g. `/valopankki`).
- **`packages/worker` (`@valopankki/worker`)** — Worker package placeholder (`valopankki-worker`); image variant processing currently runs inside `@valopankki/api` using either `sharp` (`WORK_BACKEND=local`) or `fffleet` (`WORK_BACKEND=fleet`).
- **`packages/shared` (`@valopankki/shared`)** — Shared TypeScript utilities and types.

Additional internal documentation:

- Architecture Decision Records: [`docs/adr/`](./docs/adr/)
- API & Integration Contracts: [`docs/openapi.json`](./docs/openapi.json), [`docs/canva-api-contract.md`](./docs/canva-api-contract.md), [`docs/clearance-check-contract.md`](./docs/clearance-check-contract.md)
- Agent & architecture guidance: [`CLAUDE.md`](./CLAUDE.md)

## Local Development

### Prerequisites

- **Node.js** `>=22`
- **pnpm** `10.15.0`
- **Docker** & **Docker Compose** (for PostgreSQL 16 and VersityGW S3)

### Setup

1. Start local infrastructure (`postgres:16-alpine` on port `5433`, `versity/versitygw:latest` on port `9005`):

   ```bash
   docker compose up -d
   ```

2. Configure `.env` (see [`.env.example`](./.env.example)):

   ```bash
   cp .env.example .env
   ```

3. Install dependencies, generate Prisma client, and apply the RLS app role and migrations:

   ```bash
   pnpm install
   pnpm --filter @valopankki/api db:generate
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f packages/api/prisma/app_role.sql
   pnpm --filter @valopankki/api exec prisma migrate deploy
   ```

4. Start API (`http://localhost:3000`) and Web UI (`http://localhost:4173`, proxying `/api` to `localhost:3000`):
   ```bash
   pnpm dev
   ```

## Scripts

| Command                             | Description                                                         |
| ----------------------------------- | ------------------------------------------------------------------- |
| `pnpm dev`                          | Run `@valopankki/api` and `@valopankki/web` dev servers in parallel |
| `pnpm build`                        | Build all workspace packages (`pnpm -r build`)                      |
| `pnpm test`                         | Run Vitest unit & integration test suites (`pnpm -r test`)          |
| `pnpm test:e2e`                     | Run Playwright end-to-end tests (`tests/e2e/`)                      |
| `pnpm typecheck`                    | Run TypeScript typechecking across all packages                     |
| `pnpm lint`                         | Run ESLint across the repository                                    |
| `pnpm format` / `pnpm format:check` | Format or check formatting with Prettier                            |
| `pnpm admin`                        | Run the tenant & webhook management CLI (`packages/api/src/cli.ts`) |

## Key Endpoints

- **Health & Observability:**
  - `GET /health` — returns `{ status: 'ok', service: 'valopankki-api' }`
  - `GET /metrics` — Prometheus metrics (`prom-client`), gated by `METRICS_BEARER_TOKEN` (`404` when unset, `401` when unauthorized)
  - `GET /docs` & `GET /docs/json` — Swagger UI and OpenAPI 3 specification
- **Authentication (Tunnus OIDC + PKCE session cookies & Bearer JWTs):**
  - `GET/POST /api/auth/authorize`, `GET /api/auth/callback`, `GET /api/auth/userinfo`, `POST /api/auth/logout`, `GET /.well-known/openid-configuration`
  - Group-based RBAC via `[parish/<parish-slug>/]valopankki-<collection>-<rightslevel>` (`viewer`, `user`, `uploader`, `editor`, `admin`) and platform superuser groups; `mock:` Bearer tokens are supported in local dev/test.
- **Core REST API (`/api/v1/`):**
  - `/api/v1/assets`, `/api/v1/brand-kit`, `/api/v1/collections`, `/api/v1/usage-logs`, `/api/v1/notifications`, `/api/v1/personal`, `/api/v1/parishes`, `/api/v1/admin`
  - `/api/v1/clearance` (`/formats`, `/check` — currently a stub returning `green` pending GDPR vault integration)
- **Canva API:**
  - `/api/canva/v1/*`
- **MCP Server & OAuth Relay:**
  - `POST /mcp`, `HEAD /mcp` (Streamable HTTP MCP server)
  - `GET /oauth/authorize`, `POST /oauth/token`, `GET /.well-known/oauth-protected-resource`, `GET /.well-known/oauth-authorization-server`

## Environment Variables

| Variable                                                                                                     | Purpose                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                               | PostgreSQL connection string                                                                                                                                |
| `PORT`, `HOST`                                                                                               | API bind address (defaults: `3000`, `0.0.0.0`)                                                                                                              |
| `DOMAIN_PATH`                                                                                                | Optional subpath mount (e.g. `/valopankki`; default `/`)                                                                                                    |
| `PUBLIC_URL`, `BASE_URL`                                                                                     | Public externally reachable URL for OIDC callbacks, discovery, and MCP metadata                                                                             |
| `WEB_DIST_PATH`                                                                                              | Override path to built `@valopankki/web` static files                                                                                                       |
| `LOG_LEVEL`                                                                                                  | Pino log level (default `info`, `silent` in `test`)                                                                                                         |
| `METRICS_BEARER_TOKEN`                                                                                       | Bearer token protecting `GET /metrics`                                                                                                                      |
| `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`                          | VersityGW / S3 storage configuration                                                                                                                        |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`                                   | Tunnus OIDC authentication settings                                                                                                                         |
| `TUNNUS_URL`, `TUNNUS_RELAY_TOKEN`, `TUNNUS_MAIL_FROM`                                                       | Tunnus mail/notification relay (`TUNNUS_NOTIFICATION_TOKEN`, `TUNNUS_MAIL_RELAY_TOKEN`, `TUNNUS_SMS_RELAY_TOKEN`, `TUNNUS_PUSH_RELAY_TOKEN` also supported) |
| `DISCOVERY_ENABLED`, `TUNNUS_CLIENT_ID`, `TUNNUS_CLIENT_SECRET`, `DISCOVERY_VENUE`, `DISCOVERY_ORGANIZATION` | Optional `@tunnus/discovery` service registration                                                                                                           |
| `DIRECTORY_ENABLED`, `TUNNUS_DIRECTORY_CLIENT_ID`, `TUNNUS_DIRECTORY_CLIENT_SECRET`, `DIRECTORY_STAFF_GROUP` | Optional Tunnus staff directory integration                                                                                                                 |
| `RESOURCESPACE_URL`, `RESOURCESPACE_API_USER`, `RESOURCESPACE_API_KEY`, `RESOURCE_SPACE_CREDENTIAL_KEY`      | Optional ResourceSpace integration and 32-byte AES-256-GCM key (hex or base64) for stored credentials                                                       |
| `WORK_BACKEND`, `FFFLEET_URL`, `FFFLEET_TOKEN`, `FFFLEET_CLIENT_ID`, `FFFLEET_CLIENT_SECRET`                 | Image variant backend: `local` (default, uses `sharp`) or `fleet` (`fffleet`)                                                                               |

## Docker & CI/CD

- **Container build ([`Dockerfile`](./Dockerfile)):** Multi-stage `node:22-bookworm-slim` image running `node packages/api/dist/index.js` on port `3000`.
  - `LOCAL_PROCESSING=true` (default): includes optional `sharp` dependency for `WORK_BACKEND=local`.
  - `LOCAL_PROCESSING=false`: installs `--no-optional` (omits `sharp`), producing the `-lean` variant for `WORK_BACKEND=fleet`.
- **GitHub Actions (`.github/workflows/`):**
  - [`ci.yml`](./.github/workflows/ci.yml) — Runs on `push` to `main` and `pull_request` with `postgres:16-alpine` and `versity/versitygw:latest`: runs `app_role.sql`, `prisma migrate deploy`, `format:check`, `lint`, `typecheck`, `test`, and `build`.
  - [`docker-publish.yml`](./.github/workflows/docker-publish.yml) — Runs on `push` to `main` and `v*` tags; publishes standard and `-lean` images to `ghcr.io/jsilvanus/valopankki` (`sha-*`, `edge`, semver, and `latest` on `v*` tags).
  - [`format.yml`](./.github/workflows/format.yml) — Auto-formats PR branches on open, `main` after PR merge, non-main branches on hourly schedule, and via `workflow_dispatch`.

Deployment configuration for Riihimäen seurakunta lives in the separate deploy repository (`riksunsrk/valopankki`, cloned locally under `deploy/mediakirjasto`).
