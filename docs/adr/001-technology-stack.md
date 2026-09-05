# ADR-001: Technology Stack

- Status: Accepted
- Date: 2026-09-05

## Context

Valopankki is a multi-tenant rights-managed image bank for parish and church organizations. The application needs a first-class REST API because the web application is only one client; future integrations such as the Canva app and other church systems may also consume the API.

The system also needs PostgreSQL with strong tenant isolation, S3-compatible object storage, asynchronous image processing and notifications, and a responsive web UI.

## Decision

We will use an API-first architecture:

- **Backend:** Node.js + TypeScript + Fastify
- **Web frontend:** React + Vite + TypeScript
- **Database:** PostgreSQL
- **ORM:** Prisma
- **Tenant isolation:** PostgreSQL Row-Level Security (RLS), with organization context established for each database transaction
- **Validation:** Zod
- **Object storage:** S3-compatible storage; MinIO for local development and Hetzner Object Storage for production
- **Image processing:** Sharp
- **Background jobs:** pg-boss, using PostgreSQL rather than introducing Redis initially
- **Styling:** Tailwind CSS
- **Authentication:** magic-link authentication with secure HTTP-only browser sessions; optional external SSO can be added later
- **Email:** provider abstraction with a transactional email provider in production
- **API documentation:** OpenAPI generated from the API schemas
- **Testing:** Vitest for unit/integration tests and Playwright for browser E2E tests
- **Development/deployment:** Docker Compose, with initial production deployment on a Hetzner VPS

The repository will be structured as a pnpm monorepo, with separate application packages for the API, web application, and background worker, plus shared TypeScript code.

## Rationale

### API-first rather than Next.js

React + Vite keeps the browser application clearly separated from the API. This is preferable because Valopankki's API is expected to serve clients beyond the web UI, especially the Canva integration and possible future church integrations.

Next.js was considered but rejected for the initial architecture because server-side rendering is not a primary requirement for the authenticated, highly interactive image-library application.

### Prisma rather than Drizzle

Prisma provides a strong developer experience, mature migrations and relation handling, and excellent TypeScript integration. PostgreSQL RLS remains the database-level tenant-isolation mechanism; Prisma will be used with carefully scoped transactions/raw SQL where required to establish the RLS context.

### PostgreSQL as the platform database

PostgreSQL provides the relational model, transactions, constraints, JSON support, RLS, and job-queue capabilities needed by the application. It avoids introducing additional infrastructure where PostgreSQL is sufficient.

### Separate background worker

CPU- and I/O-heavy operations such as image processing, watermarking, email delivery, consent expiry processing, and scheduled notifications should not run inside normal HTTP requests. A separate worker will consume pg-boss jobs.

## Consequences

### Positive

- Clear API boundary for future clients and integrations
- Strong database-enforced tenant isolation
- One primary data infrastructure: PostgreSQL
- Excellent TypeScript developer experience
- Simple local development with Docker Compose
- No Redis dependency initially
- Web application can evolve independently from API clients

### Negative / trade-offs

- More moving parts than a single Next.js application
- RLS requires disciplined transaction/context handling with connection pooling
- Prisma's abstractions must occasionally be supplemented with PostgreSQL-specific SQL for RLS and advanced database features
- Separate worker deployment and monitoring are required

## Rejected Alternatives

### Next.js + Prisma

Rejected as the primary architecture because the project is intentionally API-first and expects non-web API consumers.

### React/Vite + Drizzle

Rejected in favor of Prisma for its migration, relation, and general developer-experience advantages. Drizzle may still be reconsidered if PostgreSQL-specific functionality proves substantially easier to implement with it.

### Redis + BullMQ

Deferred. PostgreSQL + pg-boss is sufficient initially and reduces operational complexity. Redis can be introduced later if workload characteristics justify it.
