CREATE TYPE "publication_status" AS ENUM (
  'DRAFT',
  'PUBLISHED',
  'PAUSED',
  'COMPLETED',
  'CANCELLED',
  'ARCHIVED'
);

CREATE TYPE "seat_hold_status" AS ENUM (
  'ACTIVE',
  'EXPIRED',
  'RELEASED',
  'CONSUMED'
);

CREATE TYPE "discount_type" AS ENUM ('PERCENTAGE', 'FIXED');

CREATE TYPE "order_status" AS ENUM (
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CANCELLED',
  'EXPIRED',
  'RECONCILIATION_REQUIRED'
);

CREATE TYPE "payment_status" AS ENUM (
  'NOT_REQUIRED',
  'CREATED',
  'PENDING',
  'CAPTURED',
  'FAILED',
  'REFUND_PENDING',
  'REFUNDED',
  'RECONCILIATION_REQUIRED'
);

CREATE TABLE "venues" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(160) NOT NULL,
  "city" VARCHAR(100) NOT NULL,
  "address" VARCHAR(300) NOT NULL,
  "venue_type" VARCHAR(40) NOT NULL,
  "facilities" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "venues_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "venue_halls" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "venue_id" UUID NOT NULL REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "name" VARCHAR(120) NOT NULL,
  "capacity" INTEGER NOT NULL CHECK ("capacity" > 0),
  "turnaround_minutes" INTEGER NOT NULL DEFAULT 30 CHECK ("turnaround_minutes" >= 0 AND "turnaround_minutes" <= 360),
  "layout" JSONB NOT NULL,
  "layout_version" INTEGER NOT NULL DEFAULT 1 CHECK ("layout_version" >= 1),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "venue_halls_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "venue_halls_venue_id_name_key" UNIQUE ("venue_id", "name")
);

ALTER TABLE "events"
  ADD COLUMN "publication_status" "publication_status" NOT NULL DEFAULT 'PUBLISHED',
  ADD COLUMN "venue_id" UUID REFERENCES "venues"("id") ON DELETE SET NULL ON UPDATE RESTRICT,
  ADD COLUMN "hall_id" UUID REFERENCES "venue_halls"("id") ON DELETE SET NULL ON UPDATE RESTRICT,
  ADD COLUMN "series_id" UUID,
  ADD COLUMN "duration_minutes" INTEGER CHECK ("duration_minutes" IS NULL OR ("duration_minutes" >= 15 AND "duration_minutes" <= 1440)),
  ADD COLUMN "class_prices" JSONB,
  ADD COLUMN "poster_url" VARCHAR(500),
  ADD COLUMN "banner_url" VARCHAR(500),
  ADD COLUMN "trailer_url" VARCHAR(500),
  ADD COLUMN "age_guidance" VARCHAR(40),
  ADD COLUMN "organizer" VARCHAR(120),
  ADD COLUMN "cancellation_policy" VARCHAR(400);

CREATE INDEX "events_series_id_starts_at_idx" ON "events"("series_id", "starts_at");
CREATE INDEX "events_hall_id_starts_at_idx" ON "events"("hall_id", "starts_at");

CREATE TABLE "seat_holds" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "event_id" UUID NOT NULL REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "status" "seat_hold_status" NOT NULL DEFAULT 'ACTIVE',
  "total_ticket_price_minor" BIGINT NOT NULL CHECK ("total_ticket_price_minor" >= 0),
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "seat_holds_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "seat_holds_event_id_status_expires_at_idx" ON "seat_holds"("event_id", "status", "expires_at");
CREATE INDEX "seat_holds_user_id_status_idx" ON "seat_holds"("user_id", "status");

CREATE TABLE "seat_hold_items" (
  "hold_id" UUID NOT NULL REFERENCES "seat_holds"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "event_seat_id" UUID NOT NULL REFERENCES "event_seats"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "seat_id" TEXT NOT NULL,
  "seat_class" TEXT NOT NULL,
  "price_minor" INTEGER NOT NULL CHECK ("price_minor" >= 0),
  CONSTRAINT "seat_hold_items_pkey" PRIMARY KEY ("hold_id", "event_seat_id")
);

CREATE INDEX "seat_hold_items_event_seat_id_idx" ON "seat_hold_items"("event_seat_id");

CREATE TABLE "food_products" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "venue_id" UUID REFERENCES "venues"("id") ON DELETE SET NULL ON UPDATE RESTRICT,
  "event_id" UUID REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "name" VARCHAR(120) NOT NULL,
  "category" VARCHAR(60) NOT NULL,
  "description" VARCHAR(400),
  "image_url" VARCHAR(500),
  "price_minor" INTEGER NOT NULL CHECK ("price_minor" >= 0),
  "stock_available" INTEGER NOT NULL CHECK ("stock_available" >= 0),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "food_products_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "food_products_event_id_idx" ON "food_products"("event_id");
CREATE INDEX "food_products_venue_id_idx" ON "food_products"("venue_id");

CREATE TABLE "coupons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(40) NOT NULL UNIQUE,
  "title" VARCHAR(140) NOT NULL,
  "description" VARCHAR(400),
  "discount_type" "discount_type" NOT NULL,
  "discount_value" INTEGER NOT NULL CHECK ("discount_value" > 0),
  "min_order_minor" BIGINT NOT NULL DEFAULT 0 CHECK ("min_order_minor" >= 0),
  "max_discount_minor" BIGINT CHECK ("max_discount_minor" IS NULL OR "max_discount_minor" >= 0),
  "event_id" UUID REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "category" VARCHAR(60),
  "starts_at" TIMESTAMPTZ(3) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "usage_limit" INTEGER CHECK ("usage_limit" IS NULL OR "usage_limit" > 0),
  "used_count" INTEGER NOT NULL DEFAULT 0 CHECK ("used_count" >= 0),
  "per_user_limit" INTEGER NOT NULL DEFAULT 1 CHECK ("per_user_limit" > 0),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupons_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "coupons_valid_window" CHECK ("expires_at" > "starts_at")
);

CREATE TABLE "commercial_orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "event_id" UUID NOT NULL REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "hold_id" UUID REFERENCES "seat_holds"("id") ON DELETE SET NULL ON UPDATE RESTRICT,
  "booking_id" UUID UNIQUE REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "idempotency_key" VARCHAR(120) NOT NULL,
  "ticket_quantity" INTEGER NOT NULL CHECK ("ticket_quantity" > 0),
  "seat_snapshot" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "ticket_subtotal_minor" BIGINT NOT NULL CHECK ("ticket_subtotal_minor" >= 0),
  "addon_subtotal_minor" BIGINT NOT NULL DEFAULT 0 CHECK ("addon_subtotal_minor" >= 0),
  "convenience_fee_minor" BIGINT NOT NULL DEFAULT 0 CHECK ("convenience_fee_minor" >= 0),
  "discount_minor" BIGINT NOT NULL DEFAULT 0 CHECK ("discount_minor" >= 0),
  "final_total_minor" BIGINT NOT NULL CHECK ("final_total_minor" >= 0),
  "coupon_code" VARCHAR(40),
  "status" "order_status" NOT NULL,
  "payment_status" "payment_status" NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commercial_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "commercial_orders_user_idempotency_key" UNIQUE ("user_id", "idempotency_key")
);

CREATE INDEX "commercial_orders_event_id_idx" ON "commercial_orders"("event_id");
CREATE INDEX "commercial_orders_user_id_created_at_idx" ON "commercial_orders"("user_id", "created_at" DESC);

CREATE TABLE "commercial_order_addons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL REFERENCES "commercial_orders"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "product_id" UUID NOT NULL REFERENCES "food_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "product_name" VARCHAR(120) NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "unit_price_minor" INTEGER NOT NULL CHECK ("unit_price_minor" >= 0),
  "line_total_minor" BIGINT NOT NULL CHECK ("line_total_minor" >= 0),
  "stock_restored" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "commercial_order_addons_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "coupon_redemptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "coupon_id" UUID NOT NULL REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "order_id" UUID NOT NULL UNIQUE REFERENCES "commercial_orders"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "discount_minor" BIGINT NOT NULL CHECK ("discount_minor" >= 0),
  "redeemed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "coupon_redemptions_coupon_user_idx" ON "coupon_redemptions"("coupon_id", "user_id");

CREATE TABLE "payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "order_id" UUID NOT NULL UNIQUE REFERENCES "commercial_orders"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "provider" VARCHAR(40) NOT NULL,
  "provider_order_id" VARCHAR(120) NOT NULL UNIQUE,
  "provider_payment_id" VARCHAR(120) UNIQUE,
  "amount_minor" BIGINT NOT NULL CHECK ("amount_minor" >= 0),
  "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
  "status" "payment_status" NOT NULL,
  "captured_at" TIMESTAMPTZ(3),
  "failure_reason" VARCHAR(240),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "payment_webhook_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "provider_event_id" VARCHAR(120) NOT NULL UNIQUE,
  "payment_id" UUID REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE RESTRICT,
  "event_type" VARCHAR(80) NOT NULL,
  "processed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "refunds" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "payment_id" UUID NOT NULL REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "booking_id" UUID REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE RESTRICT,
  "amount_minor" BIGINT NOT NULL CHECK ("amount_minor" >= 0),
  "status" VARCHAR(40) NOT NULL,
  "reason" VARCHAR(240),
  "provider_refund_id" VARCHAR(120),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(3),
  CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "issued_tickets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "booking_id" UUID NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "event_id" UUID NOT NULL REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "ticket_code" VARCHAR(40) NOT NULL UNIQUE,
  "seat_id" VARCHAR(40),
  "seat_class" VARCHAR(40) NOT NULL DEFAULT 'standard',
  "price_minor" INTEGER NOT NULL CHECK ("price_minor" >= 0),
  "status" VARCHAR(32) NOT NULL DEFAULT 'VALID',
  "qr_token" VARCHAR(240) NOT NULL,
  "checked_in_at" TIMESTAMPTZ(3),
  "checked_in_by_id" UUID REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "issued_tickets_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "issued_tickets_booking_id_idx" ON "issued_tickets"("booking_id");
CREATE INDEX "issued_tickets_event_id_status_idx" ON "issued_tickets"("event_id", "status");

CREATE TABLE "ticket_check_ins" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "ticket_id" UUID NOT NULL REFERENCES "issued_tickets"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "event_id" UUID NOT NULL REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "scanned_by_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "outcome" VARCHAR(40) NOT NULL,
  "scanned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ticket_check_ins_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ticket_check_ins_event_id_scanned_at_idx" ON "ticket_check_ins"("event_id", "scanned_at" DESC);

CREATE TABLE "reviews" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "event_id" UUID NOT NULL REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
  "comment" VARCHAR(1000) NOT NULL,
  "verified_booking" BOOLEAN NOT NULL DEFAULT false,
  "status" VARCHAR(32) NOT NULL DEFAULT 'PUBLISHED',
  "reported_count" INTEGER NOT NULL DEFAULT 0 CHECK ("reported_count" >= 0),
  "moderation_reason" VARCHAR(240),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reviews_event_id_user_id_key" UNIQUE ("event_id", "user_id")
);

CREATE TABLE "notifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  "type" VARCHAR(50) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "body" VARCHAR(500) NOT NULL,
  "href" VARCHAR(200),
  "read_at" TIMESTAMPTZ(3),
  "dedupe_key" VARCHAR(160) UNIQUE,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "actor_id" UUID REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT,
  "action" VARCHAR(80) NOT NULL,
  "entity_type" VARCHAR(60) NOT NULL,
  "entity_id" VARCHAR(80) NOT NULL,
  "outcome" VARCHAR(32) NOT NULL DEFAULT 'SUCCESS',
  "summary" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs"("entity_type", "entity_id");
