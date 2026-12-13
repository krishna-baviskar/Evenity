import { numberedLayout } from '../events/numbered-layout.ts';
import { createHash } from 'node:crypto';

import {
  materializeSeats,
  type VenueConfiguration,
} from '../events/venue-seating.ts';
import {
  CITY_CODES,
  type PersistedHallRecord,
  type SupportedCity,
} from './generate-venues.ts';
import {
  buildDistributedDayOffset,
  formatEventCode,
  IST_LIVE_EVENT_SLOTS,
  scheduleFutureSlot,
  type HallScheduleTracker,
} from './generate-showtimes.ts';
import {
  computeCategoryPriceMinor,
  computeClassPrices,
  type CatalogueCategory,
} from './pricing.ts';

export type LiveDemoCategory = Exclude<CatalogueCategory, 'cinema'>;

export const DEMO_EVENT_QUOTAS: Readonly<Record<LiveDemoCategory, number>> = {
  concert: 40,
  comedy: 30,
  theatre: 30,
  musical: 20,
  conference: 20,
  'performing arts': 20,
};

const CATEGORY_CODE_PREFIX: Readonly<Record<LiveDemoCategory, string>> = {
  concert: 'CONCERT',
  comedy: 'COMEDY',
  theatre: 'THEATRE',
  musical: 'MUSICAL',
  conference: 'CONF',
  'performing arts': 'PARTS',
};

const CATEGORY_ARTWORK: Readonly<Record<LiveDemoCategory, readonly string[]>> =
  {
    concert: [
      '/programme/concert.jpg',
      '/programme/repertoire/night-stage.jpg',
      '/programme/repertoire/live-stage.jpg',
    ],
    comedy: ['/programme/comedy.webp'],
    theatre: ['/programme/theatre.jpg'],
    musical: ['/programme/musicals.webp'],
    conference: ['/programme/conference.jpg'],
    'performing arts': ['/programme/dance.jpg'],
  };

interface ShowSeed {
  titleBase: string;
  performer: string;
  genre: string;
  language: string;
  durationMinutes: number;
  ageGuidance: string;
  organizer: string;
  blurb: string;
}

const CONCERT_SEEDS: readonly ShowSeed[] = [
  {
    titleBase: 'Neon Tide Sessions',
    performer: 'The Monsoon Quartet (Demo Ensemble)',
    genre: 'Indie Rock',
    language: 'English',
    durationMinutes: 135,
    ageGuidance: '16+',
    organizer: 'Evenity Live Studio (Demo)',
    blurb:
      'Layered electric guitars, analog brass pads, and contemporary percussion in an immersive live set.',
  },
  {
    titleBase: 'Raga & Resonance',
    performer: 'Aarav Deshpande Collective (Fictional)',
    genre: 'Classical Fusion',
    language: 'Hindi',
    durationMinutes: 120,
    ageGuidance: 'U',
    organizer: 'Raga Acoustic Works (Demo)',
    blurb:
      'Hindustani classical improvisation woven into modern orchestral strings and acoustic rhythms.',
  },
  {
    titleBase: 'Midnight Pulse Analog',
    performer: 'Kiran Vaidya & Synth Collective (Fictional)',
    genre: 'Electronic',
    language: 'English',
    durationMinutes: 150,
    ageGuidance: '18+',
    organizer: 'Pulse Soundscapes (Demo)',
    blurb:
      'Live modular synthesizer arrangements paired with synchronized architectural lighting.',
  },
  {
    titleBase: 'Coastal Winds Unplugged',
    performer: 'Malabar Strings Collective (Fictional)',
    genre: 'Acoustic Folk',
    language: 'Malayalam',
    durationMinutes: 110,
    ageGuidance: 'U',
    organizer: 'Harbour Stage Collective (Demo)',
    blurb:
      'Intimate unplugged folk ballads and coastal percussion tailored for resonant concert halls.',
  },
  {
    titleBase: 'Deccan Brass & Groove',
    performer: 'Charminar Soul Ensemble (Fictional)',
    genre: 'Jazz & Soul',
    language: 'Telugu',
    durationMinutes: 125,
    ageGuidance: '12+',
    organizer: 'Deccan Sound Guild (Demo)',
    blurb:
      'Horn-driven grooves, warm upright bass, and high-energy concert arrangements.',
  },
  {
    titleBase: 'Saffron Twilight Live',
    performer: 'Nandini Kulkarni & Ensemble (Fictional)',
    genre: 'Sufi & Contemporary',
    language: 'Marathi',
    durationMinutes: 130,
    ageGuidance: 'U',
    organizer: 'Meridian Live Presents (Demo)',
    blurb:
      'Poetic vocal recitals backed by acoustic guitar, tabla, and chamber strings.',
  },
  {
    titleBase: 'Bayshore Electric Night',
    performer: 'Marina Skyline Band (Fictional)',
    genre: 'Pop & Synth',
    language: 'Tamil',
    durationMinutes: 140,
    ageGuidance: '12+',
    organizer: 'Orbit Touring Works (Demo)',
    blurb:
      'Upbeat chorus anthems, live percussion solos, and multi-tier stadium lighting.',
  },
  {
    titleBase: 'Hooghly Echoes Tour',
    performer: 'Tarak Chatterjee Trio (Fictional)',
    genre: 'Indie Folk',
    language: 'Bengali',
    durationMinutes: 115,
    ageGuidance: 'U',
    organizer: 'Eastern Stage Collective (Demo)',
    blurb:
      'Story-driven acoustic songs blending eastern folk melodies with modern harmonies.',
  },
];

const COMEDY_SEEDS: readonly ShowSeed[] = [
  {
    titleBase: 'Late Checkout Comedy Hour',
    performer: 'Rohan Malhotra (Fictional Comic)',
    genre: 'Observational Comedy',
    language: 'Hindi',
    durationMinutes: 85,
    ageGuidance: '16+',
    organizer: 'Spotlight Comedy Guild (Demo)',
    blurb:
      'Sharp stories about commuter rail chaos, family group chats, and midnight hostel cooking.',
  },
  {
    titleBase: 'Ctrl+Alt+Laugh',
    performer: 'Shruti Narayanan (Fictional Comic)',
    genre: 'Stand-up Comedy',
    language: 'English',
    durationMinutes: 80,
    ageGuidance: '16+',
    organizer: 'Spotlight Comedy Guild (Demo)',
    blurb:
      'Stand-up reflections on remote work standups, smart home mishaps, and city traffic.',
  },
  {
    titleBase: 'Chai & Punchlines',
    performer: 'Amey Gokhale (Fictional Comic)',
    genre: 'Regional Stand-up',
    language: 'Marathi',
    durationMinutes: 90,
    ageGuidance: '12+',
    organizer: 'Deccan Laugh House (Demo)',
    blurb:
      'Fast-paced Marathi storytelling on neighbourhood cricket, weddings, and housing society meetings.',
  },
  {
    titleBase: 'Two Mics No Filter',
    performer: 'Siddharth & Kavya Duo (Fictional)',
    genre: 'Improv Comedy',
    language: 'Hindi',
    durationMinutes: 95,
    ageGuidance: '18+',
    organizer: 'Improv Basement Club (Demo)',
    blurb:
      'Unscripted audience-prompted scenes and musical comedy skits built live on stage.',
  },
  {
    titleBase: 'Filter Kaapi Chronicles',
    performer: 'Pranav Subramanian (Fictional Comic)',
    genre: 'Stand-up Comedy',
    language: 'Tamil',
    durationMinutes: 85,
    ageGuidance: '12+',
    organizer: 'Southside Comedy Room (Demo)',
    blurb:
      'Warm observational humour covering engineering hostels, cricket debates, and cinema tropes.',
  },
  {
    titleBase: 'Bengaluru Gridlock Diaries',
    performer: 'Nikhil Gowda (Fictional Comic)',
    genre: 'Satire & Stand-up',
    language: 'Kannada',
    durationMinutes: 80,
    ageGuidance: '16+',
    organizer: 'Garden City Comedy (Demo)',
    blurb:
      'Wry observations on tech jargon, coffee snobbery, and finding a cab during monsoon showers.',
  },
];

const THEATRE_SEEDS: readonly ShowSeed[] = [
  {
    titleBase: 'The Glass Harbour',
    performer: 'Meridian Repertory Players (Fictional)',
    genre: 'Modern Drama',
    language: 'English',
    durationMinutes: 125,
    ageGuidance: '12+',
    organizer: 'Meridian Theatre Trust (Demo)',
    blurb:
      'A chamber drama set inside a coastal lighthouse where three siblings settle a decade-old secret.',
  },
  {
    titleBase: 'Wada Chirebandi Revisited',
    performer: 'Sahyadri Natya Mandal (Fictional)',
    genre: 'Classic Stage',
    language: 'Marathi',
    durationMinutes: 145,
    ageGuidance: 'U',
    organizer: 'Sahyadri Stage Works (Demo)',
    blurb:
      'An evocative family drama exploring heritage, ambition, and reconciliation under one courtyard roof.',
  },
  {
    titleBase: 'Paper Lanterns at Dusk',
    performer: 'Naya Rangmanch Troupe (Fictional)',
    genre: 'Contemporary Drama',
    language: 'Hindi',
    durationMinutes: 115,
    ageGuidance: '12+',
    organizer: 'Rangmanch Ensemble (Demo)',
    blurb:
      'Ensemble theatre weaving live foley sound design with poetic monologue in an intimate proscenium.',
  },
  {
    titleBase: 'The Clockmaker of Park Street',
    performer: 'Calcutta Proscenium Guild (Fictional)',
    genre: 'Period Mystery',
    language: 'Bengali',
    durationMinutes: 130,
    ageGuidance: '12+',
    organizer: 'Bengal Stage Collective (Demo)',
    blurb:
      'A gripping theatrical mystery set in a 1950s clock shop where every chime reveals a clue.',
  },
  {
    titleBase: 'Letters Never Posted',
    performer: 'Deccan Dramatic Society (Fictional)',
    genre: 'Stage Comedy-Drama',
    language: 'Telugu',
    durationMinutes: 110,
    ageGuidance: 'U',
    organizer: 'Meridian Theatre Trust (Demo)',
    blurb:
      'Two retired postmasters discover an attic chest of unsent letters and set out to deliver them.',
  },
];

const MUSICAL_SEEDS: readonly ShowSeed[] = [
  {
    titleBase: 'Starlight Over Malabar',
    performer: 'Aurora Pit Orchestra & Cast (Fictional)',
    genre: 'Broadway-Style Musical',
    language: 'English',
    durationMinutes: 145,
    ageGuidance: 'U',
    organizer: 'Aurora Musical Productions (Demo)',
    blurb:
      'A full-stage musical featuring live pit percussion, choreographed ensembles, and illuminated sets.',
  },
  {
    titleBase: 'Sangeet Sagar: The Journey',
    performer: 'Navrang Musical Ensemble (Fictional)',
    genre: 'Musical Theatre',
    language: 'Hindi',
    durationMinutes: 150,
    ageGuidance: 'U',
    organizer: 'Navrang Stage Studio (Demo)',
    blurb:
      'Original theatrical ballads and grand choral choreography celebrating travelling theatre companies.',
  },
  {
    titleBase: 'Velvet Curtains & Brass',
    performer: 'West Stage Chorus (Fictional)',
    genre: 'Jazz Musical',
    language: 'English',
    durationMinutes: 135,
    ageGuidance: '12+',
    organizer: 'West Stage Guild (Demo)',
    blurb:
      'A backstage comedy-musical packed with brass fanfares, tap choreography, and quick-change staging.',
  },
  {
    titleBase: 'Monsoon Melodies Live',
    performer: 'Kaveri Stage Singers (Fictional)',
    genre: 'Folk Musical',
    language: 'Tamil',
    durationMinutes: 130,
    ageGuidance: 'U',
    organizer: 'Aurora Musical Productions (Demo)',
    blurb:
      'An ensemble musical storytelling production uniting live folk rhythms with dramatic staging.',
  },
];

const CONFERENCE_SEEDS: readonly ShowSeed[] = [
  {
    titleBase: 'India Distributed Systems Forum',
    performer: 'Dr. Ira Deshmukh & Panel (Fictional)',
    genre: 'Technology',
    language: 'English',
    durationMinutes: 240,
    ageGuidance: 'U',
    organizer: 'Apex Tech Summits (Demo)',
    blurb:
      'Architectural deep dives into resilient PostgreSQL clusters, event streaming, and zero-downtime deploys.',
  },
  {
    titleBase: 'Design & Spatial Web Summit',
    performer: 'Devika Nair & Studio Leads (Fictional)',
    genre: 'Product Design',
    language: 'English',
    durationMinutes: 210,
    ageGuidance: 'U',
    organizer: 'Apex Design Guild (Demo)',
    blurb:
      'Talks and live demos covering WebGL interfaces, accessible motion systems, and typography craft.',
  },
  {
    titleBase: 'Sustainable Cities Conclave',
    performer: 'Prof. Vikramaditya Rao (Fictional)',
    genre: 'Urban Innovation',
    language: 'English',
    durationMinutes: 180,
    ageGuidance: 'U',
    organizer: 'Civic Futures Forum (Demo)',
    blurb:
      'Keynote sessions on urban transit corridors, acoustic architecture, and civic cultural hubs.',
  },
  {
    titleBase: 'Independent Cinema & Sound Lab',
    performer: 'Suhasini Menon & Crew (Fictional)',
    genre: 'Media & Arts',
    language: 'Hindi',
    durationMinutes: 195,
    ageGuidance: 'U',
    organizer: 'Cinema Craft Collective (Demo)',
    blurb:
      'Masterclasses on colour grading, immersive spatial audio mixing, and independent distribution.',
  },
];

const PERFORMING_ARTS_SEEDS: readonly ShowSeed[] = [
  {
    titleBase: 'Rhythm of the Monsoon',
    performer: 'Kalakshetra Contemporary Troupe (Fictional)',
    genre: 'Classical Dance',
    language: 'Tamil',
    durationMinutes: 105,
    ageGuidance: 'U',
    organizer: 'Aurora Performing Arts (Demo)',
    blurb:
      'Bharatanatyam choreography accompanied by live mridangam, violin, and dynamic stage lighting.',
  },
  {
    titleBase: 'Silk & Silhouette',
    performer: 'NrityaTarang Ensemble (Fictional)',
    genre: 'Kathak Fusion',
    language: 'Hindi',
    durationMinutes: 100,
    ageGuidance: 'U',
    organizer: 'Nritya Studio Collective (Demo)',
    blurb:
      'Percussive Kathak footwork paired with contemporary minimalist stage design and ambient strings.',
  },
  {
    titleBase: 'Kochi Tide: Movement Piece',
    performer: 'Backwater Dance Collective (Fictional)',
    genre: 'Contemporary Dance',
    language: 'Malayalam',
    durationMinutes: 95,
    ageGuidance: 'U',
    organizer: 'Malabar Arts Trust (Demo)',
    blurb:
      'Physical theatre and fluid contemporary movement inspired by maritime rhythms and folklore.',
  },
  {
    titleBase: 'Arias & Acoustic Chamber',
    performer: 'Bombay Chamber Soloists (Fictional)',
    genre: 'Opera & Recital',
    language: 'English',
    durationMinutes: 110,
    ageGuidance: 'U',
    organizer: 'Meridian Arts Society (Demo)',
    blurb:
      'An acoustic evening of chamber opera excerpts, piano duets, and dramatic vocal storytelling.',
  },
];

const SEEDS_BY_CATEGORY: Readonly<
  Record<LiveDemoCategory, readonly ShowSeed[]>
> = {
  concert: CONCERT_SEEDS,
  comedy: COMEDY_SEEDS,
  theatre: THEATRE_SEEDS,
  musical: MUSICAL_SEEDS,
  conference: CONFERENCE_SEEDS,
  'performing arts': PERFORMING_ARTS_SEEDS,
};

export interface DemoLiveEventPlan {
  eventCode: string;
  seriesId: string;
  name: string;
  category: LiveDemoCategory;
  city: SupportedCity;
  venue: string;
  venueId: string;
  hallId: string;
  language: string;
  genre: string;
  performer: string;
  synopsis: string;
  dateTime: Date;
  durationMinutes: number;
  ticketPriceMinor: number;
  classPrices?: Record<string, number> | undefined;
  seatsAvailable: number;
  totalCapacity: number;
  bookingMode: 'GENERAL_ADMISSION' | 'ASSIGNED_SEATING';
  venueLayout: VenueConfiguration;
  posterUrl: string;
  bannerUrl: string;
  ageGuidance: string;
  organizer: string;
  cancellationPolicy: string;
}

function deterministicUuidV5(seed: string): string {
  const bytes = createHash('sha256').update(seed).digest();
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

function allocateCategoryCounts(
  targetCount: number,
): Record<LiveDemoCategory, number> {
  const categories = Object.keys(DEMO_EVENT_QUOTAS) as LiveDemoCategory[];
  const totalQuota = categories.reduce(
    (sum, cat) => sum + DEMO_EVENT_QUOTAS[cat],
    0,
  );

  if (targetCount === totalQuota) {
    return { ...DEMO_EVENT_QUOTAS };
  }

  const allocated: Record<LiveDemoCategory, number> = {
    concert: 0,
    comedy: 0,
    theatre: 0,
    musical: 0,
    conference: 0,
    'performing arts': 0,
  };

  let remaining = Math.max(0, targetCount);
  for (const cat of categories) {
    const share = Math.floor(
      (targetCount * DEMO_EVENT_QUOTAS[cat]) / totalQuota,
    );
    allocated[cat] = share;
    remaining -= share;
  }

  let cursor = 0;
  while (remaining > 0) {
    const cat = categories[cursor % categories.length]!;
    allocated[cat] += 1;
    remaining -= 1;
    cursor += 1;
  }

  return allocated;
}

function pickHallForDemoEvent(
  hallsByCity: Map<SupportedCity, PersistedHallRecord[]>,
  city: SupportedCity,
  category: LiveDemoCategory,
  preferAssigned: boolean,
): PersistedHallRecord {
  const cityHalls = hallsByCity.get(city) ?? [];
  const findRole = (role: PersistedHallRecord['role']) =>
    cityHalls.find((h) => h.role === role);

  if (category === 'concert') {
    return (
      (preferAssigned ? findRole('concert-seated') : findRole('concert-ga')) ??
      findRole('concert-ga') ??
      cityHalls[0]!
    );
  }
  if (category === 'comedy') {
    return (
      findRole('comedy-studio') ?? findRole('theatre-main') ?? cityHalls[0]!
    );
  }
  if (
    category === 'theatre' ||
    category === 'musical' ||
    category === 'performing arts'
  ) {
    return (
      findRole('theatre-main') ?? findRole('comedy-studio') ?? cityHalls[0]!
    );
  }
  return (
    findRole('conference-hall') ?? findRole('theatre-main') ?? cityHalls[0]!
  );
}

export interface BuildDemoLiveEventsOptions {
  halls: readonly PersistedHallRecord[];
  tracker: HallScheduleTracker;
  now: Date;
  targetCount?: number | undefined;
  assignedRatio?: number | undefined;
}

const DEMO_CANCELLATION_POLICY =
  'Simulated demonstration listing — not a real commercial ticket. Eligible cancellations restore demo seats strictly before start time.';

export function buildDemoLiveEventPlans(
  options: BuildDemoLiveEventsOptions,
): DemoLiveEventPlan[] {
  const targetCount = options.targetCount ?? 160;
  const assignedRatio = options.assignedRatio ?? 0.375; // 60 of 160 assigned-seating (~8.5k seats)
  const counts = allocateCategoryCounts(targetCount);

  const hallsByCity = new Map<SupportedCity, PersistedHallRecord[]>();
  for (const hall of options.halls) {
    const list = hallsByCity.get(hall.city) ?? [];
    list.push(hall);
    hallsByCity.set(hall.city, list);
  }
  const cities = [...hallsByCity.keys()];
  if (cities.length === 0) {
    throw new Error('At least one city with configured halls is required.');
  }

  const plans: DemoLiveEventPlan[] = [];
  const categories = Object.keys(DEMO_EVENT_QUOTAS) as LiveDemoCategory[];
  const citySerialByCatAndCity = new Map<string, number>();

  for (const category of categories) {
    const count = counts[category];
    const seeds = SEEDS_BY_CATEGORY[category];
    const prefix = CATEGORY_CODE_PREFIX[category];
    const artworkList = CATEGORY_ARTWORK[category];

    for (let i = 0; i < count; i += 1) {
      const city = cities[plans.length % cities.length]!;
      const catCityKey = `${category}:${city}`;
      const citySerial = (citySerialByCatAndCity.get(catCityKey) ?? 0) + 1;
      citySerialByCatAndCity.set(catCityKey, citySerial);

      const seed = seeds[i % seeds.length]!;
      const cycle = Math.floor(i / seeds.length);
      const titleSuffix = cycle === 0 ? '' : ` · Edition ${cycle + 1}`;
      const name = `${seed.titleBase}${titleSuffix}`;

      const preferAssigned = i < Math.ceil(count * assignedRatio);
      const hall = pickHallForDemoEvent(
        hallsByCity,
        city,
        category,
        preferAssigned,
      );

      const useAssigned =
        preferAssigned && hall.layout.bookingMode === 'ASSIGNED_SEATING';
      const venueLayout: VenueConfiguration = useAssigned
        ? hall.layout
        : {
            bookingMode: 'GENERAL_ADMISSION',
            venueType: hall.layout.venueType,
          };

      const capacity = useAssigned
        ? materializeSeats(hall.layout.blocks ?? []).length
        : hall.capacity;

      const eventCode = formatEventCode(
        `DEMO-${prefix}-${CITY_CODES[city]}-${String(citySerial).padStart(2, '0')}`,
      );
      const basePrice = computeCategoryPriceMinor(category, eventCode);
      const seatClasses = useAssigned
        ? [...new Set((hall.layout.blocks ?? []).map((b) => b.seatClass))]
        : [];
      const classPrices = useAssigned
        ? computeClassPrices(basePrice, seatClasses)
        : undefined;

      const dateTime = scheduleFutureSlot({
        tracker: options.tracker,
        hallId: hall.id,
        durationMinutes: seed.durationMinutes,
        turnaroundMinutes: hall.turnaroundMinutes,
        now: options.now,
        preferredDayOffset: buildDistributedDayOffset(plans.length),
        preferredSlotIndex: (plans.length + i) % IST_LIVE_EVENT_SLOTS.length,
        slots: IST_LIVE_EVENT_SLOTS,
      });

      if (!dateTime) {
        continue;
      }

      const artwork = artworkList[i % artworkList.length]!;
      const synopsis = `${seed.blurb} Simulated Evenity demonstration event in ${city}.`;

      plans.push({
        eventCode,
        seriesId: deterministicUuidV5(`evenity:demo-show:${eventCode}`),
        name,
        category,
        city,
        venue: `${hall.venueName} · ${hall.name}`,
        venueId: hall.venueId,
        hallId: hall.id,
        language: seed.language,
        genre: seed.genre,
        performer: seed.performer.slice(0, 100),
        synopsis: synopsis.slice(0, 1200),
        dateTime,
        durationMinutes: seed.durationMinutes,
        ticketPriceMinor: basePrice,
        ...(classPrices ? { classPrices } : {}),
        seatsAvailable: capacity,
        totalCapacity: capacity,
        bookingMode: 'ASSIGNED_SEATING',
        venueLayout: numberedLayout(
          capacity,
          venueLayout.venueType,
          venueLayout,
        ),
        posterUrl: artwork,
        bannerUrl: artwork,
        ageGuidance: seed.ageGuidance,
        organizer: seed.organizer.slice(0, 120),
        cancellationPolicy: DEMO_CANCELLATION_POLICY,
      });
    }
  }

  return plans;
}
