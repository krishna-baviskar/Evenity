import { createHash } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.ts';
import { createDatabase } from '../database.ts';
import { materializeSeats } from '../events/venue-seating.ts';
import { numberedLayout } from '../events/numbered-layout.ts';

const programme = [
  {
    code: 'MET',
    name: 'Metropolis',
    category: 'cinema',
    art: 'metropolis.jpg',
    genre: 'Science fiction',
    minutes: 150,
    synopsis:
      'A divided city rises in towering Art Deco silhouettes. A silent classic on the big screen.',
  },
  {
    code: 'AFTER',
    name: 'After Hours Club',
    category: 'concert',
    art: 'night-stage.jpg',
    genre: 'Electronic',
    minutes: 120,
    synopsis:
      'A late set of house, broken beats and analogue synths at the Dockyard.',
  },
  {
    code: 'GEN',
    name: 'The General',
    category: 'cinema',
    art: 'general.png',
    genre: 'Adventure comedy',
    minutes: 80,
    synopsis:
      'Buster Keaton takes the controls in a locomotive chase full of silent-era stunt work.',
  },
  {
    code: 'OPEN',
    name: 'Open Air Sessions',
    category: 'festival',
    art: 'live-stage.jpg',
    genre: 'Indie music',
    minutes: 180,
    synopsis:
      'An afternoon of guitar bands and acoustic sets on the Harbour Lawn.',
  },
  {
    code: 'COL',
    name: 'College',
    category: 'cinema',
    art: 'college.jpg',
    genre: 'Silent comedy',
    minutes: 75,
    synopsis:
      'An unlikely athlete takes on the campus sports field in this Buster Keaton comedy.',
  },
];
const blocks = [
  {
    id: 'stalls',
    label: 'Stalls',
    rowLabels: ['A', 'B', 'C', 'D'],
    seatsPerRow: 10,
    seatClass: 'Standard',
  },
  {
    id: 'circle',
    label: 'Dress circle',
    rowLabels: ['E', 'F'],
    seatsPerRow: 8,
    seatClass: 'Premium',
  },
];
const seats = materializeSeats(blocks);
const url = process.env.DATABASE_URL;
if (
  !url ||
  !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)
)
  throw new Error('Use the local development database.');
const db = createDatabase(url);
const now = new Date();
const month = new Date(
  Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
);
const edition = month.toISOString().slice(0, 7);
try {
  const inserted = await db.$transaction(async (tx) => {
    let count = 0;
    for (const [i, item] of programme.entries()) {
      const film = item.category === 'cinema';
      const digest = createHash('sha256')
        .update(edition + item.code)
        .digest('hex');
      const seriesId = [
        digest.slice(0, 8),
        digest.slice(8, 12),
        '4' + digest.slice(13, 16),
        '8' + digest.slice(17, 20),
        digest.slice(20, 32),
      ].join('-');
      for (const hour of film ? [10, 14] : [13]) {
        const dateTime = new Date(
          Date.UTC(
            month.getUTCFullYear(),
            month.getUTCMonth(),
            4 + i,
            hour,
            30,
          ),
        );
        const eventCode = 'EV-' + edition + '-' + item.code + '-' + hour;
        if (
          await tx.event.findUnique({
            where: { eventCode },
            select: { id: true },
          })
        )
          continue;
        const capacity = film ? seats.length : 180;
        const layout = numberedLayout(capacity, item.category);
        await tx.event.create({
          data: {
            eventCode,
            dateTime,
            name: item.name,
            city: 'Mumbai',
            category: item.category,
            genre: item.genre,
            venue: film
              ? 'Aurora Picturehouse, Screen One'
              : item.category === 'concert'
                ? 'Dockyard Room'
                : 'Harbour Lawn',
            synopsis: item.synopsis,
            organizer: 'Evenity Studio',
            durationMinutes: item.minutes,
            posterUrl: '/programme/repertoire/' + item.art,
            ticketPriceMinor: film ? 25000 : 65000,
            totalCapacity: capacity,
            seatsAvailable: capacity,
            ...(film
              ? {
                  seriesId,
                  bookingMode: 'ASSIGNED_SEATING',
                  classPrices: { Standard: 25000, Premium: 35000 },
                  venueLayout: {
                    bookingMode: 'ASSIGNED_SEATING',
                    venueType: 'cinema',
                    blocks,
                  },
                  eventSeats: { createMany: { data: seats } },
                }
              : {
                  bookingMode: 'ASSIGNED_SEATING',
                  venueLayout: layout as Prisma.InputJsonObject,
                  eventSeats: {
                    createMany: { data: materializeSeats(layout.blocks ?? []) },
                  },
                }),
          },
        });
        count++;
      }
    }
    return count;
  });
  console.log(edition, inserted, 'performances added');
} finally {
  await db.$disconnect();
}
