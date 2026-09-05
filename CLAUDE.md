# Valopankki — Claude Code Guidance

## Architecture decisions

Architectural decisions are recorded in `docs/adr/`.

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
- Tenant isolation: PostgreSQL Row-Level Security (RLS)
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

PostgreSQL RLS is a database-level safety boundary for multi-tenancy. Application code must establish the organization context correctly for each database transaction and must not rely solely on application-level `org_id` filters.

See `docs/adr/001-technology-stack.md` for the complete decision and rationale.
