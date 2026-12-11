import type { Response, Test } from 'supertest';
import { expect } from 'vitest';

import type { EventTestContext } from './test-events.ts';

export async function contendForEvent(
  context: EventTestContext,
  eventId: string,
  queueRequests: (queue: (request: Test) => Promise<void>) => Promise<void>,
): Promise<Response[]> {
  const connection = await context.connect();
  const pending: Promise<Response>[] = [];
  try {
    await connection.query('BEGIN');
    const locked = await connection.query(
      'SELECT id FROM events WHERE id = $1 FOR UPDATE',
      [eventId],
    );
    expect(locked.rowCount).toBe(1);

    await queueRequests(async (request) => {
      const response = request.timeout({ deadline: 12_000 }).then((res) => res);
      pending.push(response);
      void response.catch(() => {});

      await expect
        .poll(
          async () => {
            const { rows } = await connection.query<{ waiting: number }>(`
              WITH RECURSIVE blocked(pid) AS (
                SELECT pg_backend_pid()
                UNION
                SELECT waiter.pid
                FROM blocked
                JOIN pg_locks waiter ON NOT waiter.granted
                  AND blocked.pid = ANY(pg_blocking_pids(waiter.pid))
                JOIN pg_locks event_lock ON event_lock.pid = waiter.pid
                  AND event_lock.relation = 'events'::regclass
                  AND event_lock.granted
              )
              SELECT count(*)::int - 1 AS waiting FROM blocked
            `);
            return rows[0]?.waiting;
          },
          { timeout: 3_000 },
        )
        .toBe(pending.length);
    });

    await connection.query('COMMIT');
    return await Promise.all(pending);
  } finally {
    try {
      await connection.end();
    } finally {
      await Promise.allSettled(pending);
    }
  }
}
