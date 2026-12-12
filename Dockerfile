# Multi-stage production build for Valopankki
# Stage 1: Build frontend and TypeScript backend
FROM node:22-bookworm-slim AS builder
WORKDIR /app

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy ALL workspace files first (manifests and source)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY packages/shared ./packages/shared
COPY packages/worker ./packages/worker
COPY packages/api ./packages/api
COPY packages/web ./packages/web

# Install dependencies
RUN pnpm install --frozen-lockfile

# Generate Prisma Client (needed before build)
RUN pnpm --filter @valopankki/api exec -- npx prisma generate

# Build with optional base URL for subdirectory deployments (e.g., /valopankki/)
ARG VITE_BASE_URL=/
ENV VITE_BASE_URL=${VITE_BASE_URL}

# Build all packages
RUN pnpm --filter @valopankki/shared build
RUN pnpm --filter @valopankki/worker build
RUN pnpm --filter @valopankki/web build
RUN pnpm --filter @valopankki/api build

# Stage 2: Production runner
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0
ENV WEB_DIST_PATH=/app/packages/web/dist

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy package manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/worker/package.json ./packages/worker/
COPY packages/api/package.json ./packages/api/
COPY packages/web/package.json ./packages/web/

# LOCAL_PROCESSING=true keeps sharp (in-process image variants, WORK_BACKEND=local).
# LOCAL_PROCESSING=false builds the -lean image without sharp; use it with WORK_BACKEND=fleet.
ARG LOCAL_PROCESSING=true

# Install production dependencies only
RUN if [ "$LOCAL_PROCESSING" = "true" ]; then \
      pnpm install --prod --frozen-lockfile; \
    else \
      pnpm install --prod --frozen-lockfile --no-optional; \
    fi

# Copy compiled outputs from builder
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/worker/dist ./packages/worker/dist
COPY --from=builder /app/packages/api/dist ./packages/api/dist
COPY --from=builder /app/packages/api/prisma ./packages/api/prisma
COPY --from=builder /app/packages/web/dist ./packages/web/dist

# Generate Prisma client for runtime
RUN pnpm --filter @valopankki/api db:generate

EXPOSE 3000

CMD ["node", "packages/api/dist/index.js"]
