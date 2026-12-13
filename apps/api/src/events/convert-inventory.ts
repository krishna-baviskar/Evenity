import type { Client } from 'pg';
import { numberedLayout } from './numbered-layout.ts';
import { materializeSeats, venueConfigurationSchema } from './venue-seating.ts';

export async function convertInventory(db: Client, preview = false) {
  await db.query('BEGIN');
  try {
    await db.query("SET LOCAL lock_timeout='5s'");
    const { rows } = await db.query<{
      id: string;
      category: string;
      total_capacity: number;
      available_seats: number;
      venue_layout: unknown;
    }>(`
      SELECT id,category,total_capacity,available_seats,venue_layout FROM events
      WHERE booking_mode='GENERAL_ADMISSION' ORDER BY id FOR UPDATE`);
    const totals = { events: rows.length, seats: 0, sold: 0 };
    const layouts = new Map<string, ReturnType<typeof materializeSeats>>();
    const events = rows.map((event) => {
      const layout = numberedLayout(
        event.total_capacity,
        event.category,
        venueConfigurationSchema.safeParse(event.venue_layout).data,
      );
      const key = JSON.stringify(layout);
      if (!layouts.has(key))
        layouts.set(key, materializeSeats(layout.blocks ?? []));
      totals.seats += event.total_capacity;
      totals.sold += event.total_capacity - event.available_seats;
      return { id: event.id, layout };
    });
    await db.query(
      `CREATE TEMP TABLE conversion ON COMMIT DROP AS
      SELECT * FROM jsonb_to_recordset($1) AS x(id uuid, layout jsonb)`,
      [JSON.stringify(events)],
    );
    // Reserve a deterministic consecutive range for each existing booking.
    await db.query(
      `CREATE TEMP TABLE allocations ON COMMIT DROP AS
      WITH sold AS (
        SELECT b.event_id,b.id AS booking_id,n-1 AS position,
          row_number() OVER (PARTITION BY b.event_id ORDER BY b.booked_at,b.id,n) AS ordinal
        FROM bookings b JOIN conversion c ON c.id=b.event_id
        CROSS JOIN LATERAL generate_series(1,b.ticket_quantity) n WHERE b.status='CONFIRMED'
      )
      SELECT c.id AS event_id,s.value AS seat,b.booking_id,b.position
      FROM conversion c JOIN jsonb_to_recordset($1) AS l(layout jsonb,seats jsonb) ON l.layout=c.layout
      CROSS JOIN LATERAL jsonb_array_elements(l.seats) WITH ORDINALITY s(value,ordinal)
      LEFT JOIN sold b ON b.event_id=c.id AND b.ordinal=s.ordinal`,
      [
        JSON.stringify(
          [...layouts].map(([key, seats]) => ({
            layout: JSON.parse(key),
            seats,
          })),
        ),
      ],
    );
    const inserted =
      await db.query(`INSERT INTO event_seats(event_id,seat_id,block_id,row_label,seat_number,seat_class,active_booking_id)
      SELECT event_id,seat->>'seatId',seat->>'blockId',seat->>'rowLabel',(seat->>'seatNumber')::int,seat->>'seatClass',booking_id
      FROM allocations`);
    const assigned =
      await db.query(`INSERT INTO booking_seats(booking_id,event_seat_id,seat_id,sort_order)
      SELECT a.booking_id,s.id,s.seat_id,a.position FROM allocations a
      JOIN event_seats s ON s.event_id=a.event_id AND s.seat_id=a.seat->>'seatId'
      WHERE a.booking_id IS NOT NULL`);
    const tickets = await db.query(`WITH passes AS (
      SELECT t.id,t.booking_id,row_number() OVER (PARTITION BY t.booking_id ORDER BY t.created_at,t.id)-1 AS position
      FROM issued_tickets t JOIN conversion c ON c.id=t.event_id WHERE t.seat_id IS NULL)
      UPDATE issued_tickets t SET seat_id=a.seat->>'seatId',seat_class=a.seat->>'seatClass'
      FROM passes p JOIN allocations a USING(booking_id,position) WHERE t.id=p.id`);
    const updated =
      await db.query(`UPDATE events e SET booking_mode='ASSIGNED_SEATING',venue_layout=c.layout,updated_at=now()
      FROM conversion c WHERE e.id=c.id AND e.total_capacity=(SELECT count(*) FROM event_seats s WHERE s.event_id=e.id)
      AND e.available_seats=(SELECT count(*) FROM event_seats s WHERE s.event_id=e.id AND active_booking_id IS NULL)
      AND e.total_capacity-e.available_seats=(SELECT coalesce(sum(ticket_quantity),0) FROM bookings WHERE event_id=e.id AND status='CONFIRMED')`);
    if (
      inserted.rowCount !== totals.seats ||
      assigned.rowCount !== totals.sold ||
      tickets.rowCount !== totals.sold ||
      updated.rowCount !== totals.events
    )
      throw new Error(
        'Inventory or ticket counts disagree. Conversion rolled back.',
      );
    await db.query(preview ? 'ROLLBACK' : 'COMMIT');
    return totals;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}
