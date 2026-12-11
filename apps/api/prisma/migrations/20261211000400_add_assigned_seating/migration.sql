CREATE TYPE "booking_mode" AS ENUM ('GENERAL_ADMISSION', 'ASSIGNED_SEATING');

ALTER TABLE "events"
  ADD COLUMN "booking_mode" "booking_mode" NOT NULL DEFAULT 'GENERAL_ADMISSION',
  ADD COLUMN "venue_layout" JSONB;

CREATE TABLE "event_seats" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_id" UUID NOT NULL,
    "seat_id" TEXT NOT NULL,
    "block_id" TEXT NOT NULL,
    "row_label" TEXT NOT NULL,
    "seat_number" INTEGER NOT NULL,
    "seat_class" TEXT NOT NULL,
    "active_booking_id" UUID,

    CONSTRAINT "event_seats_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "event_seats_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT "event_seats_active_booking_id_fkey" FOREIGN KEY ("active_booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "event_seats_seat_id_format" CHECK ("seat_id" ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$'),
    CONSTRAINT "event_seats_seat_number_positive" CHECK ("seat_number" > 0)
);

CREATE UNIQUE INDEX "event_seats_event_id_seat_id_key" ON "event_seats"("event_id", "seat_id");
CREATE INDEX "event_seats_event_id_active_booking_id_idx" ON "event_seats"("event_id", "active_booking_id");

CREATE TABLE "booking_seats" (
    "booking_id" UUID NOT NULL,
    "event_seat_id" UUID NOT NULL,
    "seat_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "booking_seats_pkey" PRIMARY KEY ("booking_id", "event_seat_id"),
    CONSTRAINT "booking_seats_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT "booking_seats_event_seat_id_fkey" FOREIGN KEY ("event_seat_id") REFERENCES "event_seats"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT "booking_seats_sort_order_nonnegative" CHECK ("sort_order" >= 0)
);

CREATE INDEX "booking_seats_booking_id_sort_order_idx" ON "booking_seats"("booking_id", "sort_order");
