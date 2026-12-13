-- Alter existing users table safely for optional OAuth-only accounts, profile picture reference, and account disablement.
ALTER TABLE "users"
  ALTER COLUMN "password_hash" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "avatar_url" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "disabled_at" TIMESTAMPTZ(3);

-- Create federated OAuth identities table keyed by external provider + verified subject identifier.
CREATE TABLE "oauth_identities" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "provider" VARCHAR(32) NOT NULL,
  "provider_subject" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "oauth_identities_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "oauth_identities_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX "oauth_identities_provider_provider_subject_key"
  ON "oauth_identities"("provider", "provider_subject");

CREATE UNIQUE INDEX "oauth_identities_user_id_provider_key"
  ON "oauth_identities"("user_id", "provider");

CREATE INDEX "oauth_identities_user_id_idx"
  ON "oauth_identities"("user_id");

-- Create expiring single-use challenge nonces for stateless serverless CSRF & replay protection.
CREATE TABLE "oauth_challenges" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "provider" VARCHAR(32) NOT NULL,
  "nonce_hash" VARCHAR(128) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "consumed_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "oauth_challenges_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "oauth_challenges_expires_at_idx"
  ON "oauth_challenges"("expires_at");
