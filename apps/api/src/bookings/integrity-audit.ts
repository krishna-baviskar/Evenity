import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';

interface EventDiscrepancy {
  id: string;
  seatsAvailable: number;
  totalCapacity: number;
  confirmedTickets: string;
  codes: string[];
}

interface BookingDiscrepancy {
  id: string;
  codes: string[];
}

interface AuditCounts {
  eventsChecked: string;
  bookingsChecked: string;
}

function auditEvents(database: Prisma.TransactionClient) {
  return database.$queryRaw<EventDiscrepancy[]>`
    WITH confirmed AS (
      SELECT event_id, sum(ticket_quantity::numeric) AS tickets
      FROM bookings
      WHERE status = 'CONFIRMED'
      GROUP BY event_id
    ),
    assigned_counts AS (
      SELECT event_id,
             count(*)::numeric AS total_seats,
             count(*) FILTER (WHERE active_booking_id IS NULL)::numeric AS open_seats
      FROM event_seats
      GROUP BY event_id
    ),
    event_checks AS (
      SELECT e.id, e.available_seats AS "seatsAvailable",
             e.total_capacity AS "totalCapacity",
             coalesce(c.tickets, 0)::text AS "confirmedTickets",
             array_remove(ARRAY[
               CASE WHEN e.available_seats NOT BETWEEN 0 AND e.total_capacity
                    THEN 'AVAILABILITY_OUT_OF_BOUNDS' END,
               CASE WHEN e.total_capacity <> e.available_seats + coalesce(c.tickets, 0)
                    THEN 'CAPACITY_MISMATCH' END,
               CASE WHEN e.deleted_at IS NOT NULL AND coalesce(c.tickets, 0) > 0
                    THEN 'DELETED_EVENT_HAS_CONFIRMED_BOOKINGS' END,
               CASE WHEN e.booking_mode = 'ASSIGNED_SEATING'
                         AND coalesce(ac.total_seats, 0) <> e.total_capacity
                    THEN 'ASSIGNED_SEAT_CAPACITY_MISMATCH' END,
               CASE WHEN e.booking_mode = 'ASSIGNED_SEATING'
                         AND coalesce(ac.open_seats, 0) <> e.available_seats
                    THEN 'ASSIGNED_SEAT_AVAILABILITY_MISMATCH' END
             ], NULL) AS codes
      FROM events e
      LEFT JOIN confirmed c ON c.event_id = e.id
      LEFT JOIN assigned_counts ac ON ac.event_id = e.id
    )
    SELECT * FROM event_checks WHERE cardinality(codes) > 0 ORDER BY id
  `;
}

function auditBookings(database: Prisma.TransactionClient) {
  return database.$queryRaw<BookingDiscrepancy[]>`
    WITH booking_checks AS (
      SELECT b.id, array_remove(ARRAY[
        CASE WHEN b.ticket_quantity <= 0 OR b.unit_price_minor < 0 OR b.total_price_minor < 0
             THEN 'QUANTITY_OR_PRICE_OUT_OF_BOUNDS' END,
        CASE WHEN b.total_price_minor <> b.unit_price_minor::bigint * b.ticket_quantity
             THEN 'PRICE_PRODUCT_MISMATCH' END,
        CASE WHEN b.currency <> 'INR' THEN 'INVALID_CURRENCY' END,
        CASE WHEN (b.status = 'CANCELLED') <> (b.cancelled_at IS NOT NULL)
             THEN 'STATUS_TIMESTAMP_MISMATCH' END,
        CASE WHEN b.cancelled_at < b.booked_at THEN 'CANCELLATION_BEFORE_BOOKING' END,
        CASE WHEN u.id IS NULL THEN 'MISSING_USER' END,
        CASE WHEN e.id IS NULL THEN 'MISSING_EVENT' END
      ], NULL) AS codes
      FROM bookings b
      LEFT JOIN users u ON u.id = b.user_id
      LEFT JOIN events e ON e.id = b.event_id
    )
    SELECT * FROM booking_checks WHERE cardinality(codes) > 0 ORDER BY id
  `;
}

export function auditBookingIntegrity(database: PrismaClient) {
  return database.$transaction(
    async (snapshot) => {
      await snapshot.$executeRaw`SET TRANSACTION READ ONLY`;
      const [counts] = await snapshot.$queryRaw<AuditCounts[]>`
      SELECT (SELECT count(*)::text FROM events) AS "eventsChecked",
             (SELECT count(*)::text FROM bookings) AS "bookingsChecked"
    `;
      if (!counts) throw new Error('Missing audit counts.');
      const eventDiscrepancies = await auditEvents(snapshot);
      const bookingDiscrepancies = await auditBookings(snapshot);

      return {
        version: 1,
        ok:
          eventDiscrepancies.length === 0 && bookingDiscrepancies.length === 0,
        ...counts,
        eventDiscrepancies,
        bookingDiscrepancies,
      };
    },
    { isolationLevel: 'RepeatableRead', timeout: 60_000 },
  );
}
