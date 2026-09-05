# ADR 002: Small Cohesive Source Files

- Status: Accepted
- Date: 2026-09-05

## Context

Valopankki will contain a Fastify API, React application, background worker, database integration, consent workflows, image processing, and extensive automated tests. Large monolithic source files become difficult to understand, review, test, and modify safely. This is particularly important when repository work is performed through GitHub-based tooling, where very large files are harder to inspect and update reliably.

## Decision

Valopankki will use **small, cohesive source files as an architectural development constraint**.

Each module, component, service, route, worker unit, utility, configuration module, and test file should have a clear and focused responsibility.

We will:

- Prefer one clear responsibility per module/component.
- Keep Fastify route handlers thin and move business logic into focused, testable services.
- Split large React pages into smaller cohesive components.
- Separate domain logic from infrastructure concerns.
- Split large test suites by behavior or domain.
- Avoid arbitrary line-count limits; file boundaries should follow responsibilities and cohesion.
- Refactor a file when it develops multiple distinct responsibilities or becomes difficult to navigate or review.

## Rationale

Small cohesive files improve:

- maintainability
- testability
- code review
- reuse
- safe incremental changes
- repository tooling and GitHub-based development

The goal is not to maximize the number of files. The goal is to keep each file understandable and independently changeable.

## Consequences

Developers should expect to create additional modules/components rather than continuously expanding a single file. Some features will therefore consist of several small files instead of one large implementation file.

This rule applies to both backend and frontend code, as well as workers, tests, configuration, and shared packages.

## Rejected alternative

A monolithic-file approach was rejected because it makes changes harder to reason about and increases the cost and risk of repository-based development and review.
