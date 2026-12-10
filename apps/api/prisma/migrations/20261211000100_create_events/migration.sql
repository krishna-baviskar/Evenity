CREATE TABLE "events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ticket_price_minor" INTEGER NOT NULL,
    "available_seats" INTEGER NOT NULL,
    "total_capacity" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "events_code_format" CHECK ("code" COLLATE "C" ~ '^[A-Z0-9][A-Z0-9._-]{0,63}$'),
    CONSTRAINT "events_name_required" CHECK ("name" ~ '[^[:space:]]'),
    CONSTRAINT "events_venue_required" CHECK ("venue" ~ '[^[:space:]]'),
    CONSTRAINT "events_category_required" CHECK ("category" ~ '[^[:space:]]'),
    CONSTRAINT "events_price_nonnegative" CHECK ("ticket_price_minor" >= 0),
    CONSTRAINT "events_capacity_nonnegative" CHECK ("total_capacity" >= 0),
    CONSTRAINT "events_seats_within_capacity" CHECK ("available_seats" BETWEEN 0 AND "total_capacity")
);

CREATE UNIQUE INDEX "events_code_key" ON "events"("code");
