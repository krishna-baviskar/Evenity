import { canonicalCity } from '@evenity/contracts/cities';

import {
  materializeSeats,
  type VenueConfiguration,
} from '../events/venue-seating.ts';
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import {
  buildCinemaAssignedLayout,
  buildCinemaGeneralLayout,
  buildConcertAssignedLayout,
  buildConcertGeneralLayout,
  buildConferenceAssignedLayout,
  buildConferenceGeneralLayout,
  buildTheatreAssignedLayout,
} from './venue-layouts.ts';

export const SUPPORTED_CITIES = [
  'Mumbai',
  'Pune',
  'Delhi-NCR',
  'Bengaluru',
  'Hyderabad',
  'Chennai',
  'Kolkata',
  'Ahmedabad',
  'Chandigarh',
  'Kochi',
] as const;

export type SupportedCity = (typeof SUPPORTED_CITIES)[number];

export const CITY_CODES: Readonly<Record<SupportedCity, string>> = {
  Mumbai: 'MUM',
  Pune: 'PUN',
  'Delhi-NCR': 'DEL',
  Bengaluru: 'BLR',
  Hyderabad: 'HYD',
  Chennai: 'CHN',
  Kolkata: 'KOL',
  Ahmedabad: 'AMD',
  Chandigarh: 'CHD',
  Kochi: 'KOC',
};

interface CityProfile {
  cinemaName: string;
  cinemaAddress: string;
  theatreName: string;
  theatreAddress: string;
  arenaName: string;
  arenaAddress: string;
}

const CITY_PROFILES: Readonly<Record<SupportedCity, CityProfile>> = {
  Mumbai: {
    cinemaName: 'Evenity Grand Cinema Mumbai',
    cinemaAddress: 'Bandra Kurla Cultural Mile, Mumbai (Simulated Venue)',
    theatreName: 'Meridian Theatre Mumbai',
    theatreAddress: 'Kala Ghoda Arts Precinct, Mumbai (Simulated Venue)',
    arenaName: 'Orbit Performance Arena Mumbai',
    arenaAddress: 'Worli Seaface Promenade, Mumbai (Simulated Venue)',
  },
  Pune: {
    cinemaName: 'Horizon Multiplex Pune',
    cinemaAddress: 'Koregaon Park Annexe, Pune (Simulated Venue)',
    theatreName: 'Aurora Performing Arts Centre Pune',
    theatreAddress: 'Deccan Gymkhana Avenue, Pune (Simulated Venue)',
    arenaName: 'Apex Convention Centre Pune',
    arenaAddress: 'Balewadi Cultural District, Pune (Simulated Venue)',
  },
  'Delhi-NCR': {
    cinemaName: 'Evenity Grand Cinema Delhi-NCR',
    cinemaAddress: 'Connaught Circus Arcade, New Delhi (Simulated Venue)',
    theatreName: 'The Spotlight Comedy Club Delhi-NCR',
    theatreAddress: 'CyberHub Arts Promenade, Gurugram (Simulated Venue)',
    arenaName: 'Apex Convention Centre Delhi-NCR',
    arenaAddress: 'Pragati Plaza Corridor, New Delhi (Simulated Venue)',
  },
  Bengaluru: {
    cinemaName: 'Horizon Multiplex Bengaluru',
    cinemaAddress: 'Indiranagar 100 Feet Road, Bengaluru (Simulated Venue)',
    theatreName: 'The Spotlight Comedy Club Bengaluru',
    theatreAddress: 'Lavelle Cultural Terrace, Bengaluru (Simulated Venue)',
    arenaName: 'Symphony Concert Hall Bengaluru',
    arenaAddress: 'Whitefield Pavilion Road, Bengaluru (Simulated Venue)',
  },
  Hyderabad: {
    cinemaName: 'Evenity Grand Cinema Hyderabad',
    cinemaAddress: 'Jubilee Hills Road No. 36, Hyderabad (Simulated Venue)',
    theatreName: 'Meridian Theatre Hyderabad',
    theatreAddress: 'Banjara Cultural Enclave, Hyderabad (Simulated Venue)',
    arenaName: 'Orbit Performance Arena Hyderabad',
    arenaAddress: 'HITEC Plaza Boulevard, Hyderabad (Simulated Venue)',
  },
  Chennai: {
    cinemaName: 'Horizon Multiplex Chennai',
    cinemaAddress: 'Nungambakkam High Road, Chennai (Simulated Venue)',
    theatreName: 'Aurora Performing Arts Centre Chennai',
    theatreAddress: 'Mylapore Sabhaa Square, Chennai (Simulated Venue)',
    arenaName: 'Symphony Concert Hall Chennai',
    arenaAddress: 'Adyar Estuary Promenade, Chennai (Simulated Venue)',
  },
  Kolkata: {
    cinemaName: 'Evenity Grand Cinema Kolkata',
    cinemaAddress: 'Park Street Heritage Block, Kolkata (Simulated Venue)',
    theatreName: 'Meridian Theatre Kolkata',
    theatreAddress: 'Nandan Cultural Circle, Kolkata (Simulated Venue)',
    arenaName: 'Symphony Concert Hall Kolkata',
    arenaAddress: 'Salt Lake Civic Esplanade, Kolkata (Simulated Venue)',
  },
  Ahmedabad: {
    cinemaName: 'Horizon Multiplex Ahmedabad',
    cinemaAddress: 'SG Highway Central, Ahmedabad (Simulated Venue)',
    theatreName: 'Aurora Performing Arts Centre Ahmedabad',
    theatreAddress: 'Sabarmati Riverfront Walk, Ahmedabad (Simulated Venue)',
    arenaName: 'Apex Convention Centre Ahmedabad',
    arenaAddress: 'Navrangpura Civic Square, Ahmedabad (Simulated Venue)',
  },
  Chandigarh: {
    cinemaName: 'Evenity Grand Cinema Chandigarh',
    cinemaAddress: 'Sector 17 Plaza, Chandigarh (Simulated Venue)',
    theatreName: 'The Spotlight Comedy Club Chandigarh',
    theatreAddress: 'Sector 26 Arts Boulevard, Chandigarh (Simulated Venue)',
    arenaName: 'Orbit Performance Arena Chandigarh',
    arenaAddress: 'IT Park Amphitheatre Link, Chandigarh (Simulated Venue)',
  },
  Kochi: {
    cinemaName: 'Horizon Multiplex Kochi',
    cinemaAddress: 'MG Road Marine Precinct, Kochi (Simulated Venue)',
    theatreName: 'Aurora Performing Arts Centre Kochi',
    theatreAddress: 'Fort Kochi Waterfront Lane, Kochi (Simulated Venue)',
    arenaName: 'Orbit Performance Arena Kochi',
    arenaAddress: 'Edappally Cultural Hub, Kochi (Simulated Venue)',
  },
};

export interface CatalogueHallPlan {
  role:
    | 'cinema-imax'
    | 'cinema-vip'
    | 'cinema-classic'
    | 'theatre-main'
    | 'comedy-studio'
    | 'concert-ga'
    | 'concert-seated'
    | 'conference-hall';
  name: string;
  capacity: number;
  turnaroundMinutes: number;
  layout: VenueConfiguration;
}

export interface CatalogueVenuePlan {
  key: string;
  name: string;
  city: SupportedCity;
  address: string;
  venueType: 'cinema' | 'theatre' | 'concert' | 'conference';
  facilities: string[];
  halls: CatalogueHallPlan[];
}

export interface PersistedHallRecord {
  id: string;
  venueId: string;
  venueName: string;
  city: SupportedCity;
  role: CatalogueHallPlan['role'];
  name: string;
  capacity: number;
  turnaroundMinutes: number;
  layout: VenueConfiguration;
}

export function buildCatalogueVenuePlans(
  cities: readonly SupportedCity[] = SUPPORTED_CITIES,
): CatalogueVenuePlan[] {
  const plans: CatalogueVenuePlan[] = [];
  for (const city of cities) {
    const profile = CITY_PROFILES[city];
    const cityCode = CITY_CODES[city];

    const cinemaMain = buildCinemaAssignedLayout();
    const cinemaVip = buildCinemaAssignedLayout({
      rows: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
      vipRecliner: true,
    });
    const cinemaGa = buildCinemaGeneralLayout();

    plans.push({
      key: `${cityCode}-CINEMA`,
      name: profile.cinemaName,
      city,
      address: profile.cinemaAddress,
      venueType: 'cinema',
      facilities: [
        '4K Laser Projection',
        'Spatial Acoustic Array',
        'Step-Free Riser Access',
      ],
      halls: [
        {
          role: 'cinema-imax',
          name: 'Obsidian IMAX Screen 1',
          capacity: materializeSeats(cinemaMain.blocks ?? []).length,
          turnaroundMinutes: 30,
          layout: cinemaMain,
        },
        {
          role: 'cinema-vip',
          name: 'Gold Recliner Screen 2',
          capacity: materializeSeats(cinemaVip.blocks ?? []).length,
          turnaroundMinutes: 30,
          layout: cinemaVip,
        },
        {
          role: 'cinema-classic',
          name: 'Classic Screen 3',
          capacity: 180,
          turnaroundMinutes: 25,
          layout: cinemaGa,
        },
      ],
    });

    const theatreMain = buildTheatreAssignedLayout(profile.theatreName, false);
    const comedyClub = buildTheatreAssignedLayout(profile.theatreName, true);

    plans.push({
      key: `${cityCode}-THEATRE`,
      name: profile.theatreName,
      city,
      address: profile.theatreAddress,
      venueType: 'theatre',
      facilities: [
        'Proscenium Stage Rig',
        'Acoustic Canopy',
        'Step-Free Orchestra Access',
      ],
      halls: [
        {
          role: 'theatre-main',
          name: 'Grand Proscenium Auditorium',
          capacity: materializeSeats(theatreMain.blocks ?? []).length,
          turnaroundMinutes: 40,
          layout: theatreMain,
        },
        {
          role: 'comedy-studio',
          name: 'Spotlight Studio Room',
          capacity: materializeSeats(comedyClub.blocks ?? []).length,
          turnaroundMinutes: 30,
          layout: comedyClub,
        },
      ],
    });

    const concertGa = buildConcertGeneralLayout();
    const concertSeated = buildConcertAssignedLayout();
    const conferenceHall = buildConferenceAssignedLayout();

    plans.push({
      key: `${cityCode}-ARENA`,
      name: profile.arenaName,
      city,
      address: profile.arenaAddress,
      venueType: 'concert',
      facilities: [
        'Arena Line-Array Sound',
        'Concourse Food Court',
        'Accessible Viewing Decks',
      ],
      halls: [
        {
          role: 'concert-ga',
          name: 'Main Arena Standing Floor',
          capacity: 500,
          turnaroundMinutes: 60,
          layout: concertGa,
        },
        {
          role: 'concert-seated',
          name: 'Arena Seated Bowl',
          capacity: materializeSeats(concertSeated.blocks ?? []).length,
          turnaroundMinutes: 45,
          layout: concertSeated,
        },
        {
          role: 'conference-hall',
          name: 'Keynote Auditorium',
          capacity: materializeSeats(conferenceHall.blocks ?? []).length,
          turnaroundMinutes: 45,
          layout: conferenceHall,
        },
      ],
    });
  }
  return plans;
}

export function resolveSelectedCities(
  requested?: readonly string[] | undefined,
): SupportedCity[] {
  if (!requested || requested.length === 0) return [...SUPPORTED_CITIES];
  const resolved: SupportedCity[] = [];
  const seen = new Set<SupportedCity>();
  for (const item of requested) {
    const canonical = canonicalCity(item);
    const matched = SUPPORTED_CITIES.find(
      (city) => city.toLowerCase() === canonical.toLowerCase(),
    );
    if (!matched) {
      throw new Error(
        `Unsupported city "${item}". Supported cities: ${SUPPORTED_CITIES.join(', ')}`,
      );
    }
    if (!seen.has(matched)) {
      seen.add(matched);
      resolved.push(matched);
    }
  }
  return resolved;
}

export interface EnsureVenuesSummary {
  halls: PersistedHallRecord[];
  existingVenues: number;
  createdVenues: number;
  existingHalls: number;
  createdHalls: number;
}

export async function ensureCatalogueVenues(
  database: PrismaClient,
  plans: readonly CatalogueVenuePlan[],
  dryRun: boolean,
): Promise<EnsureVenuesSummary> {
  const existing = await database.venue.findMany({
    include: { halls: true },
  });

  const venueByKey = new Map(
    existing.map((v) => [
      `${canonicalCity(v.city).toLowerCase()}::${v.name.trim().toLowerCase()}`,
      v,
    ]),
  );

  let existingVenues = 0;
  let createdVenues = 0;
  let existingHalls = 0;
  let createdHalls = 0;
  const persistedHalls: PersistedHallRecord[] = [];

  for (const plan of plans) {
    const lookupKey = `${plan.city.toLowerCase()}::${plan.name.toLowerCase()}`;
    let matchedVenue = venueByKey.get(lookupKey);

    if (matchedVenue) {
      existingVenues += 1;
    } else if (dryRun) {
      createdVenues += 1;
      for (const hall of plan.halls) {
        createdHalls += 1;
        persistedHalls.push({
          id: `dry-hall-${plan.key}-${hall.role}`,
          venueId: `dry-venue-${plan.key}`,
          venueName: plan.name,
          city: plan.city,
          role: hall.role,
          name: hall.name,
          capacity: hall.capacity,
          turnaroundMinutes: hall.turnaroundMinutes,
          layout: hall.layout,
        });
      }
      continue;
    } else {
      matchedVenue = await database.venue.create({
        data: {
          name: plan.name,
          city: plan.city,
          address: plan.address,
          venueType: plan.venueType,
          facilities: plan.facilities as Prisma.InputJsonArray,
          halls: {
            create: plan.halls.map((h) => ({
              name: h.name,
              capacity: h.capacity,
              turnaroundMinutes: h.turnaroundMinutes,
              layout: h.layout as Prisma.InputJsonObject,
            })),
          },
        },
        include: { halls: true },
      });
      venueByKey.set(lookupKey, matchedVenue);
      createdVenues += 1;
      createdHalls += matchedVenue.halls.length;

      for (const hallPlan of plan.halls) {
        const dbHall = matchedVenue.halls.find(
          (h) => h.name.toLowerCase() === hallPlan.name.toLowerCase(),
        )!;
        persistedHalls.push({
          id: dbHall.id,
          venueId: matchedVenue.id,
          venueName: matchedVenue.name,
          city: plan.city,
          role: hallPlan.role,
          name: dbHall.name,
          capacity: dbHall.capacity,
          turnaroundMinutes: dbHall.turnaroundMinutes,
          layout: hallPlan.layout,
        });
      }
      continue;
    }

    const hallByName = new Map(
      matchedVenue.halls.map((h) => [h.name.trim().toLowerCase(), h]),
    );
    for (const hallPlan of plan.halls) {
      let dbHall = hallByName.get(hallPlan.name.toLowerCase());
      if (dbHall) {
        existingHalls += 1;
      } else if (dryRun) {
        createdHalls += 1;
        persistedHalls.push({
          id: `dry-hall-${plan.key}-${hallPlan.role}`,
          venueId: matchedVenue.id,
          venueName: matchedVenue.name,
          city: plan.city,
          role: hallPlan.role,
          name: hallPlan.name,
          capacity: hallPlan.capacity,
          turnaroundMinutes: hallPlan.turnaroundMinutes,
          layout: hallPlan.layout,
        });
        continue;
      } else {
        dbHall = await database.venueHall.create({
          data: {
            venueId: matchedVenue.id,
            name: hallPlan.name,
            capacity: hallPlan.capacity,
            turnaroundMinutes: hallPlan.turnaroundMinutes,
            layout: hallPlan.layout as Prisma.InputJsonObject,
          },
        });
        hallByName.set(hallPlan.name.toLowerCase(), dbHall);
        createdHalls += 1;
      }

      persistedHalls.push({
        id: dbHall.id,
        venueId: matchedVenue.id,
        venueName: matchedVenue.name,
        city: plan.city,
        role: hallPlan.role,
        name: dbHall.name,
        capacity: dbHall.capacity,
        turnaroundMinutes: dbHall.turnaroundMinutes,
        layout: hallPlan.layout,
      });
    }
  }

  return {
    halls: persistedHalls,
    existingVenues,
    createdVenues,
    existingHalls,
    createdHalls,
  };
}
