# Valopankki — Claude Code Guidance

## Architecture decisions

Architectural decisions are recorded in `docs/adr/`.

**Before making architecture-related changes, Claude should first inspect the file listing of `docs/adr/`.** Use the listing to identify the available ADRs. If an ADR filename is not self-explanatory, open and read that ADR before proceeding. Do not assume the meaning or scope of an ADR from its filename alone.

Use the naming convention:

```text
docs/adr/NNN-heading.md
```

Each ADR should document the decision, context, rationale, consequences, and rejected alternatives where useful. New architectural decisions should be added as the next sequentially numbered ADR rather than silently changing an existing decision.

### Current architecture

Valopankki uses an **API-first architecture**:

- Backend: Node.js + TypeScript + Fastify
- Web frontend: React + Vite + TypeScript
- Database: PostgreSQL
- ORM: Prisma
- Tenant isolation: PostgreSQL Row-Level Security (RLS) — **hard requirement**
- Validation: Zod
- Object storage: S3-compatible storage; MinIO locally and Hetzner Object Storage in production
- Image processing: Sharp
- Background jobs: pg-boss
- Styling: Tailwind CSS
- Authentication: magic links with secure HTTP-only browser sessions
- API documentation: OpenAPI
- Testing: Vitest and Playwright
- Monorepo: pnpm
- Deployment: Docker Compose, initially on a Hetzner VPS

The web application is intentionally separate from the API because the API is a first-class interface for future clients and integrations, including Canva.

Background processing runs in a separate worker rather than inside normal HTTP requests.

## Security requirements

PostgreSQL Row-Level Security (RLS) is a **hard security requirement** for multi-tenant data. It must be implemented as a real database-level isolation boundary, not treated as an optional defence-in-depth feature.

Application code must establish the organization context correctly for each database transaction and must not rely solely on application-level `org_id` filters. Any new organization-scoped table or query must be designed with RLS in mind, and RLS policies must be covered by automated tests.

See `docs/adr/001-technology-stack.md` for the complete technology decision and rationale.
