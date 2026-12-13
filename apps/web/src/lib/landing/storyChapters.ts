export const TOTAL_FRAME_COUNT = 240;
export const SOURCE_FRAME_WIDTH = 1920;
export const SOURCE_FRAME_HEIGHT = 1080;

export type ChapterAction = {
  readonly label: string;
  readonly to?: string;
  readonly href?: string;
};

export type ChapterOverlayPosition =
  'editorial-left' | 'editorial-top-left' | 'editorial-bottom-left';

export type StoryChapter = {
  readonly id: string;
  readonly number: string;
  readonly shortLabel: string;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly representativeFrame: number;
  readonly eyebrow: string;
  readonly heading: string;
  readonly description: string;
  readonly supportingNote: string;
  readonly features: readonly string[];
  readonly overlayPosition: ChapterOverlayPosition;
  readonly status: 'available' | 'preview';
  readonly statusLabel?: string;
  readonly scrollWeight: number;
  readonly dwellRatio?: number;
  readonly primaryCta?: ChapterAction;
  readonly secondaryCta?: ChapterAction;
};

export const STORY_CHAPTERS: readonly StoryChapter[] = [
  {
    id: 'discover',
    number: '01',
    shortLabel: 'Discover',
    startFrame: 1,
    endFrame: 39,
    representativeFrame: 14,
    eyebrow: '01 / DISCOVER',
    heading: 'Your next experience starts here.',
    description:
      'Discover cinema, concerts, theatre, comedy, musicals and conferences through one intuitive entertainment platform.',
    supportingNote: 'Find something worth going out for.',
    features: [
      'Cinematic event discovery',
      'Featured experiences',
      'Category-based exploration',
      'Search and event filtering',
    ],
    overlayPosition: 'editorial-left',
    status: 'available',
    scrollWeight: 0.15,
    primaryCta: { label: 'Explore Events', to: '/events' },
  },
  {
    id: 'choose-event',
    number: '02',
    shortLabel: 'Details',
    startFrame: 40,
    endFrame: 81,
    representativeFrame: 56,
    eyebrow: '02 / PERSONALIZE',
    heading: 'Every detail.\nBefore you decide.',
    description:
      'Explore event information, venue details, schedules and available ticket options before choosing your experience.',
    supportingNote: 'Know exactly what you’re booking.',
    features: [
      'Event details & synopses',
      'Venue & hall information',
      'Scheduled showtimes',
      'Ticket availability',
      'Clear INR pricing',
    ],
    overlayPosition: 'editorial-left',
    status: 'available',
    scrollWeight: 0.17,
    primaryCta: { label: 'Explore Events', to: '/events' },
  },
  {
    id: 'enter-venue',
    number: '03',
    shortLabel: 'Immerse',
    startFrame: 82,
    endFrame: 96,
    representativeFrame: 90,
    eyebrow: '03 / IMMERSE',
    heading: 'Step inside.\nBefore you arrive.',
    description:
      'Enter an interactive virtual representation of the entertainment venue and explore its seating architecture.',
    supportingNote: 'Spatial venue geometry rendered directly in your browser.',
    features: [
      'Interactive 3D environments',
      'Venue-specific architecture',
      'Rotatable camera',
      'Immersive spatial exploration',
    ],
    overlayPosition: 'editorial-top-left',
    status: 'available',
    scrollWeight: 0.1,
    dwellRatio: 0.22,
    primaryCta: { label: 'Browse Live Events', href: '#upcoming-events' },
  },
  {
    id: 'experience-seat',
    number: '04',
    shortLabel: 'Experience',
    startFrame: 97,
    endFrame: 132,
    representativeFrame: 115,
    eyebrow: '04 / EXPERIENCE',
    heading: 'Your seat.\nYour view.\nYour choice.',
    description:
      'Explore the auditorium, inspect available seating positions and experience a simulated first-person view before making a reservation.',
    supportingNote:
      'Don’t guess where you’ll sit. Experience a simulated viewpoint.',
    features: [
      'Interactive seat selection',
      'Live seat preview',
      'Simulated first-person camera',
      'Estimated viewing quality',
      'Smart adjacent-seat recommendations',
      'Availability-aware selection',
    ],
    overlayPosition: 'editorial-top-left',
    status: 'available',
    scrollWeight: 0.22,
    dwellRatio: 0.15,
    primaryCta: {
      label: 'Browse Live Events',
      href: '#upcoming-events',
    },
  },
  {
    id: 'make-it-yours',
    number: '05',
    shortLabel: 'Personalize',
    startFrame: 133,
    endFrame: 173,
    representativeFrame: 152,
    eyebrow: '05 / PERSONALIZE',
    heading: 'More than just a ticket.',
    description:
      'Personalize the entertainment experience with optional refreshments, promotional offers and transparent order totals during checkout.',
    supportingNote:
      'Illustrative visual layout · Food add-ons and coupons are supported in authenticated checkout.',
    features: [
      'Refreshments & snacks',
      'Food and beverage stock validation',
      'Promotional coupon support',
      'Transparent order totals',
      'Temporary seat holds',
    ],
    overlayPosition: 'editorial-left',
    status: 'preview',
    statusLabel: 'Product Preview',
    scrollWeight: 0.14,
  },
  {
    id: 'reserve',
    number: '06',
    shortLabel: 'Reserve',
    startFrame: 174,
    endFrame: 201,
    representativeFrame: 188,
    eyebrow: '06 / RESERVE',
    heading: 'One seamless reservation.',
    description:
      'Review and confirm your reservation through Evenity’s integrated booking workflow with row-locked inventory and exact price calculation.',
    supportingNote:
      'Illustrative checkout preview · Reservations commit atomically; payment verification runs in deterministic sandbox mode.',
    features: [
      'Clear order summary',
      'Exact price calculations',
      'Validated availability',
      'Transactional reservations',
      'Sandbox payment verification',
    ],
    overlayPosition: 'editorial-left',
    status: 'preview',
    statusLabel: 'Illustrative Checkout Preview',
    scrollWeight: 0.12,
  },
  {
    id: 'go-live',
    number: '07',
    shortLabel: 'Go Live',
    startFrame: 202,
    endFrame: 240,
    representativeFrame: 240,
    eyebrow: '07 / GO LIVE',
    heading: 'Your ticket.\nYour moment.\nGo Live.',
    description:
      'Access your confirmed reservations, open digital passes, manage eligible cancellations and prepare for your next unforgettable experience.',
    supportingNote:
      'EVENITY — GO BEYOND. GO LIVE. (QR shown in preview footage is an illustrative specimen.)',
    features: [
      'Personal booking history',
      'Signed digital ticket details',
      'Assigned seat information',
      'Eligible cancellation',
      'Printable pass & calendar export',
    ],
    overlayPosition: 'editorial-left',
    status: 'available',
    scrollWeight: 0.1,
    dwellRatio: 0.24,
    primaryCta: { label: 'Explore Events', to: '/events' },
    secondaryCta: { label: 'Create Your Account', to: '/register' },
  },
] as const;

export function chapterForFrame(
  frameNumber: number,
  chapters: readonly StoryChapter[] = STORY_CHAPTERS,
): StoryChapter {
  const clamped = Math.max(
    1,
    Math.min(TOTAL_FRAME_COUNT, Math.round(frameNumber)),
  );
  for (const chapter of chapters) {
    if (clamped >= chapter.startFrame && clamped <= chapter.endFrame) {
      return chapter;
    }
  }
  return chapters[chapters.length - 1]!;
}

export interface ReducedMotionKeyframe {
  readonly chapterId: string;
  readonly frameNumber: number;
  readonly chapter: StoryChapter;
}

export function reducedMotionKeyframes(
  chapters: readonly StoryChapter[] = STORY_CHAPTERS,
): readonly ReducedMotionKeyframe[] {
  return chapters.map((chapter) => ({
    chapterId: chapter.id,
    frameNumber: chapter.representativeFrame,
    chapter,
  }));
}
