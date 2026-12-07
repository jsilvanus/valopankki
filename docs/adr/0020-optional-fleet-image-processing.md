# ADR 0020: Optional fffleet Backend for Asset Image Variants

- Status: Proposed
- Date: 2026-12-07
- Reviewers: Juha

## Context

Asset variants (five WebP sizes and a dominant colour) were produced by sharp inside the API request. Sharp and its native libvips binaries are heavy. Image processing is moving to fffleet workers, with isolated executors.

## Decision

- `WORK_BACKEND=local|fleet` selects where variants are produced. The default is `local`. Both paths write the same `AssetVariant` rows and asset metadata under tenant RLS.
- The fleet path submits one fffleet `image` job per asset (S3 in, S3 out, metadata and colour inline) and waits for its result. Database access stays in the app.
- sharp is an optional dependency, loaded on first use. `WORK_BACKEND=local` without sharp fails at start-up.
- The Dockerfile build arg `LOCAL_PROCESSING` controls whether sharp is installed. The `-lean` image tag is built with `LOCAL_PROCESSING=false`.
- The only new dependency is the zero-dependency `fffleet` client.
- No cutover. The local path is kept until Juha approves removing it in a separate change.

## Consequences

- The fleet path requires worker S3 credentials and the `image` executor on the worker (`fffleet-executors`, media image).
- The upload request still waits for the job result. Moving to an asynchronous hand-off is a later change.
- Rollback is a variable change (`WORK_BACKEND=local`) on an image that still contains sharp.
