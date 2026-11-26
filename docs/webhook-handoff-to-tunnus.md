# Handoff: Detaching Webhooks from Valopankki to Tunnus

**Date:** 2026-11-25  
**Origin Application:** `dev/valopankki`  
**Target Destination:** `dev/tunnus` (or central parish webhook/event bus)  
**Purpose:** Guide for the agent or developer responsible for detaching the webhook notification system from Valopankki and relocating it to Tunnus.

---

## 1. Architectural Overview & Context

In Valopankki, an active notification hook system was built to alert parish staff (e.g. via Slack, Discord, or generic HTTP POST) when media assets are modified or used.

The decision has been made to centralize webhooks into **Tunnus** (`dev/tunnus`), the parish's central identity, user, and authorization hub.

When detached:

1. **Valopankki** will simply emit outbound domain events (e.g. via an internal event bus, message queue, or HTTP call to Tunnus `/api/v1/events` or `/api/v1/notifications/publish`).
2. **Tunnus** will manage the `NotificationHook` registration, user/tenant subscriptions, HMAC secrets, format adapters (Slack/Discord), and delivery retry/logging.

---

## 2. Complete Inventory of Files in Valopankki

The following files in `c:\Users\jsilv\Code\riksunsrk-apps\dev\valopankki` contain webhook notification implementations:

### A. Core Dispatcher & Logic (Dedicated to Webhooks)

- **`packages/api/src/notifications/dispatcher.ts`**
  - **Contents:**
    - `NotificationEvent`: `'asset.created' | 'asset.updated' | 'asset.deleted' | 'asset.used'`
    - `NotificationPayload` & `NotificationResult` TypeScript interfaces
    - `formatSlackPayload()`: Formats Slack Block Kit messages
    - `formatDiscordPayload()`: Formats Discord Embed cards
    - `dispatchNotification(orgId, event, data)`: Queries active hooks from DB, signs with HMAC-SHA256 if `secret` is present, executes HTTP POST with 8s timeout, and logs to `NotificationDelivery`.
  - **Action on detachment:** Extract formatters and delivery logic to Tunnus. In Valopankki, replace the DB lookup and direct HTTP delivery with a single lightweight forwarder to Tunnus.

### B. Database Schema & RLS (PostgreSQL)

- **`packages/api/prisma/schema.prisma`**
  - Models to migrate to Tunnus:
    ```prisma
    model NotificationHook {
      id         String   @id @default(uuid()) @db.Uuid
      orgId      String   @map("org_id") @db.Uuid
      name       String
      url        String
      events     String[] @default([]) // 'asset.created', 'asset.updated', 'asset.deleted', 'asset.used'
      secret     String?
      active     Boolean  @default(true)
      createdAt  DateTime @default(now()) @map("created_at")
      updatedAt  DateTime @updatedAt @map("updated_at")

      organization Organization           @relation(fields: [orgId], references: [id], onDelete: Cascade)
      deliveries   NotificationDelivery[]

      @@index([orgId, active])
      @@map("notification_hooks")
    }

    model NotificationDelivery {
      id         String   @id @default(uuid()) @db.Uuid
      hookId     String   @map("hook_id") @db.Uuid
      orgId      String   @map("org_id") @db.Uuid
      event      String
      payload    Json
      statusCode Int?     @map("status_code")
      success    Boolean
      error      String?
      createdAt  DateTime @default(now()) @map("created_at")

      hook         NotificationHook @relation(fields: [hookId], references: [id], onDelete: Cascade)
      organization Organization     @relation(fields: [orgId], references: [id], onDelete: Cascade)

      @@index([hookId, createdAt])
      @@index([orgId, createdAt])
      @@map("notification_deliveries")
    }
    ```
  - `Organization` model relations:
    - `notificationHooks NotificationHook[]`
    - `notificationDeliveries NotificationDelivery[]`
  - `AssetUsageLog` fields:
    - `notified Boolean @default(false)`
    - `notifiedAt DateTime? @map("notified_at")`
- **`packages/api/scripts/apply-rls.ts`**
  - PostgreSQL Row-Level Security policies:
    - `hooks_tenant_isolation` on `notification_hooks`
    - `deliveries_tenant_isolation` on `notification_deliveries`
    - Grants to `valopankki_app` role

### C. Fastify API Routes

- **`packages/api/src/routes/notifications.ts`**
  - CRUD & test endpoints:
    - `GET /api/v1/notifications/hooks` — list tenant hooks
    - `POST /api/v1/notifications/hooks` — register hook
    - `PUT /api/v1/notifications/hooks/:id` — update hook
    - `DELETE /api/v1/notifications/hooks/:id` — delete hook
    - `POST /api/v1/notifications/hooks/:id/test` — trigger immediate test dispatch
    - `GET /api/v1/notifications/deliveries` — list recent delivery logs
- **`packages/api/src/app.ts`**
  - Line 12: `import { notificationRoutes } from './routes/notifications.js';`
  - Line 85: `await app.register(notificationRoutes, { prefix: '/api/v1/notifications' });`

### D. Trigger Call Sites (Event Emitters in Valopankki)

These are the places where events originate in Valopankki. When webhooks are moved to Tunnus, these call sites should call the new Tunnus event forwarder:

1. **`packages/api/src/routes/assets.ts`**:
   - `POST /api/v1/assets/upload` (Line ~180): Dispatches `'asset.created'` upon successful upload and Sharp variant generation.
   - `GET /api/v1/assets/:id/download-start` (Line ~357): Dispatches `'asset.used'` with channel `'web_download'`.
   - `PATCH /api/v1/assets/:id` (Line ~411): Dispatches `'asset.updated'` with modified fields in `context.changes`.
   - `DELETE /api/v1/assets/:id` (Line ~448): Dispatches `'asset.deleted'`.
2. **`packages/api/src/routes/canva.ts`**:
   - `GET /api/canva/v1/assets/:id/use` (Line ~359): Dispatches `'asset.used'` with channel `'canva'`, `canvaDesignId`, and `canvaDesignTitle`.
3. **`packages/api/src/mcp/server.ts`**:
   - `valopankki_get_asset_download_url` (Line ~487): Dispatches `'asset.used'` with channel `'mcp_download_url'`.
   - `valopankki_use_asset` (Line ~590): Dispatches `'asset.used'` with channel `'mcp'` and `canvaDesignTitle`.
   - `valopankki_upload_asset` (Line ~780): Dispatches `'asset.created'` with channel `'mcp_upload'`.

### E. CLI Tool

- **`packages/api/src/cli.ts`**
  - Section `notify`:
    - `pnpm admin notify list <slug>`
    - `pnpm admin notify add <slug> --name ... --url ...`
    - `pnpm admin notify test <slug> [--event ...]`
    - `pnpm admin notify deliveries <slug>`
  - Section `tenant`:
    - `_count.notificationHooks` displayed in `pnpm admin tenant list` and `pnpm admin tenant info`.

### F. Automated Tests

- **`packages/api/src/notifications.test.ts`**
  - Vitest test suite testing hook registration, listing, automated dispatch on asset change, test dispatch endpoint, and delivery logging.

### G. Frontend Web UI (React SPA)

- **`packages/web/src/types.ts`**
  - `NotificationHook` & `NotificationDelivery` interfaces.
  - `Tenant.webhookCount` property.
- **`packages/web/src/api.ts`**
  - Methods: `fetchNotificationHooks()`, `createNotificationHook()`, `deleteNotificationHook()`, `testNotificationHook()`, `fetchNotificationDeliveries()`.
- **`packages/web/src/components/TenantManagementView.tsx`**
  - Webhook cards, "Lisää ilmoituskoukku" modal, "Testaa" button, and delivery logs table.
- **`packages/web/src/styles.css`**
  - Classes: `.hook-list`, `.hook-card`, `.hook-header`, `.hook-url`, `.hook-actions`, `.hook-meta`, `.hook-deliveries`, `.badge-events`, `.badge-secret`.

### H. Documentation & Specifications

- **`docs/openapi.json`**
  - Endpoints under tag `Notification Hooks`.

---

## 3. Recommended Migration Plan for the Tunnus Agent

```text
Valopankki (Asset Change / Use)
       ↓ (POST /api/v1/events)
Tunnus Central Event Bus
       ↓
Tunnus Notification Dispatcher (Slack, Discord, Generic Webhooks, Email)
       ↓
Subscribed Endpoints (Parish Viestintätiimi Slack, Discord, External CMS)
```

1. **Step 1: In `dev/tunnus`**:
   - Port `NotificationHook` and `NotificationDelivery` models to Tunnus' database schema.
   - Port `formatSlackPayload()`, `formatDiscordPayload()`, and `dispatchNotification()` from `packages/api/src/notifications/dispatcher.ts` into Tunnus.
   - Expose an internal event ingestion endpoint in Tunnus:
     `POST /api/v1/events` (protected by internal API token / mTLS).
2. **Step 2: In `dev/valopankki`**:
   - In `packages/api/src/notifications/dispatcher.ts`, replace the database query and HTTP dispatch loop with an HTTP POST to `${TUNNUS_URL}/api/v1/events`.
   - Remove `notificationRoutes` from `packages/api/src/routes/notifications.ts` or forward them to Tunnus.
   - In `packages/web`, redirect the "Ilmoituskoukut ja Webhookit" configuration link to Tunnus admin portal.
3. **Step 3: Database Cleanup**:
   - Run a migration in Valopankki dropping `notification_deliveries` and `notification_hooks` once data is migrated.

---

## 4. Payload Contract for Tunnus Ingestion

The event payload emitted by Valopankki adheres to this format:

```typescript
export interface NotificationPayload {
  event: 'asset.created' | 'asset.updated' | 'asset.deleted' | 'asset.used';
  timestamp: string; // ISO 8601
  parishSlug: string; // e.g. "riihimaki"
  asset: {
    id: string;
    title: string;
    format: string; // "svg" | "png" | "jpeg" | "webp"
    kind: string; // "logo" | "graphic" | "photo" | "symbol"
    fileName?: string;
    fileSizeBytes?: string | number;
    tags?: string[];
  };
  context?: {
    channel?: string; // "canva" | "web_download" | "mcp" | "mcp_upload"
    userId?: string;
    clientIp?: string;
    userAgent?: string;
    canvaDesignId?: string;
    canvaDesignTitle?: string;
    changes?: Record<string, unknown>;
  };
}
```

This contract is ready for direct adoption in Tunnus.
