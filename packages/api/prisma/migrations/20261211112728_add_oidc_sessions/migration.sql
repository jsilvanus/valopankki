-- CreateTable
CREATE TABLE "public"."oidc_sessions" (
    "id" UUID NOT NULL,
    "user_sub" TEXT NOT NULL,
    "user_email" TEXT NOT NULL,
    "user_name" TEXT,
    "user_groups" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "access_token" TEXT NOT NULL,
    "refresh_token" TEXT,
    "token_expires_at" TIMESTAMP(3),
    "session_token" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "last_activity_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_agent" TEXT,
    "ip_address" TEXT,

    CONSTRAINT "oidc_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "oidc_sessions_user_sub_key" ON "public"."oidc_sessions"("user_sub");

-- CreateIndex
CREATE UNIQUE INDEX "oidc_sessions_session_token_key" ON "public"."oidc_sessions"("session_token");

-- CreateIndex
CREATE INDEX "oidc_sessions_session_token_idx" ON "public"."oidc_sessions"("session_token");

-- CreateIndex
CREATE INDEX "oidc_sessions_user_sub_idx" ON "public"."oidc_sessions"("user_sub");

-- CreateIndex
CREATE INDEX "oidc_sessions_last_activity_at_idx" ON "public"."oidc_sessions"("last_activity_at");
