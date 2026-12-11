CREATE TYPE "booking_status" AS ENUM ('CONFIRMED', 'CANCELLED');

CREATE TABLE "bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "ticket_quantity" INTEGER NOT NULL,
    "unit_price_minor" INTEGER NOT NULL,
    "total_price_minor" BIGINT NOT NULL,
    "currency" TEXT NOT NULL,
    "booked_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "booking_status" NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "bookings_quantity_positive" CHECK ("ticket_quantity" > 0),
    CONSTRAINT "bookings_unit_price_nonnegative" CHECK ("unit_price_minor" >= 0),
    CONSTRAINT "bookings_total_price_nonnegative" CHECK ("total_price_minor" >= 0),
    CONSTRAINT "bookings_total_matches_quantity" CHECK ("total_price_minor" = "unit_price_minor"::BIGINT * "ticket_quantity"),
    CONSTRAINT "bookings_currency_inr" CHECK ("currency" = 'INR'),
    CONSTRAINT "bookings_cancellation_matches_status" CHECK (("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL))
);

CREATE INDEX "bookings_user_id_booked_at_id_idx" ON "bookings"("user_id", "booked_at" DESC, "id");
CREATE INDEX "bookings_event_id_status_idx" ON "bookings"("event_id", "status");
CREATE INDEX "bookings_status_idx" ON "bookings"("status");
