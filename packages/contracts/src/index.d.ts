export interface HealthResponse {
  status: 'ok';
}

export type BookingMode = 'GENERAL_ADMISSION' | 'ASSIGNED_SEATING';
export type PublicationStatus =
  'DRAFT' | 'PUBLISHED' | 'PAUSED' | 'COMPLETED' | 'CANCELLED' | 'ARCHIVED';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'CUSTOMER' | 'ADMIN';
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegistrationInput extends LoginInput {
  name: string;
}

export interface RegistrationResponse {
  user: PublicUser;
}

export interface LoginResponse {
  token: string;
  user: PublicUser;
}

export interface GoogleChallengeResponse {
  challengeId: string;
  nonce: string;
  expiresAt: string;
}

export interface GoogleLoginInput {
  credential: string;
  challengeId: string;
  expectedNonce?: string | undefined;
  linkPassword?: string | undefined;
}

export interface GoogleLinkInput {
  credential: string;
  challengeId: string;
  expectedNonce?: string | undefined;
  password: string;
}

export interface GoogleLinkResponse {
  linked: boolean;
  provider: 'GOOGLE';
}

export interface EventCreationInput {
  city?: string | null | undefined;
  language?: string | null | undefined;
  genre?: string | null | undefined;
  performer?: string | null | undefined;
  synopsis?: string | null | undefined;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPriceMinor: number;
  seatsAvailable: number;
}

export type EventUpdateInput = Partial<
  Omit<EventCreationInput, 'seatsAvailable'>
> & { venueConfiguration?: EventVenueConfigurationInput };

export interface EventPublicationInput extends EventCreationInput {
  venueConfiguration?: EventVenueConfigurationInput;
}

export interface EventDetails extends EventCreationInput {
  favourite?: boolean | undefined;
  id: string;
  totalCapacity: number;
  createdAt: string;
  updatedAt: string;
  bookingMode?: BookingMode | undefined;
  publicationStatus?: PublicationStatus | undefined;
  seriesId?: string | null | undefined;
  venueId?: string | null | undefined;
  hallId?: string | null | undefined;
  durationMinutes?: number | null | undefined;
  classPrices?: Record<string, number> | null | undefined;
  posterUrl?: string | null | undefined;
  bannerUrl?: string | null | undefined;
  trailerUrl?: string | null | undefined;
  ageGuidance?: string | null | undefined;
  organizer?: string | null | undefined;
  cancellationPolicy?: string | null | undefined;
}

export interface EventResponse {
  event: EventDetails;
}

export interface EventListResponse {
  events: EventDetails[];
}

export interface EventSearchInput {
  q?: string | undefined;
  limit?: number | undefined;
  availability?: 'available' | 'sold-out' | undefined;
  bookingMode?: 'GENERAL_ADMISSION' | 'ASSIGNED_SEATING' | undefined;
  sort?: 'upcoming' | 'recent' | 'price-asc' | 'price-desc' | undefined;
  city?: string | undefined;
  language?: string | undefined;
  genre?: string | undefined;
  performer?: string | undefined;
  eventCode?: string | undefined;
  name?: string | undefined;
  venue?: string | undefined;
  category?: string | undefined;
  startDate?: string | undefined;
  endDate?: string | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
}

export interface BookingInput {
  tickets: number;
  seatIds?: string[] | undefined;
}

export interface AddSeatsInput {
  seats: number;
}

export interface BookingDetails {
  id: string;
  eventId: string;
  tickets: number;
  unitPriceMinor: number;
  totalPriceMinor: string;
  currency: string;
  bookedAt: string;
  status: 'CONFIRMED' | 'CANCELLED';
  seatIds?: string[] | undefined;
}

export interface BookingResponse {
  booking: BookingDetails;
  event: Pick<EventDetails, 'name' | 'venue' | 'dateTime'>;
}

export interface BookingLifecycleDetails extends BookingDetails {
  cancelledAt: string | null;
}

export type BookingEventDetails = Pick<
  EventDetails,
  'eventCode' | 'name' | 'venue' | 'category' | 'dateTime'
>;

export interface BookingHistoryEntry extends BookingLifecycleDetails {
  event: BookingEventDetails;
}

export interface BookingHistoryResponse {
  bookings: BookingHistoryEntry[];
}

export interface BookingCancellationResponse {
  booking: BookingLifecycleDetails;
  event: BookingEventDetails;
}

export interface VenueBlockLayoutInput {
  id: string;
  label: string;
  rowLabels: string[];
  seatsPerRow: number;
  seatClass: string;
  idPrefix?: string | undefined;
  seatNumberStart?: number | undefined;
}

export interface EventVenueConfigurationInput {
  bookingMode: BookingMode;
  venueType:
    'cinema' | 'concert' | 'theatre' | 'sports' | 'conference' | 'festival';
  blocks?: VenueBlockLayoutInput[] | undefined;
  venueConfig?: Record<string, unknown> | undefined;
}

export interface EventSeatStatus {
  seatId: string;
  blockId: string;
  rowLabel: string;
  seatNumber: number;
  seatClass: string;
  available: boolean;
  heldByMe?: boolean | undefined;
  priceMinor?: number | undefined;
}

export interface EventVenueConfigurationResponse {
  venue: {
    eventId: string;
    bookingMode: BookingMode;
    venueType: string;
    totalSeats: number;
    availableSeats: number;
  };
}

export interface EventSeatMapResponse {
  eventId: string;
  bookingMode: BookingMode;
  venueLayout: Record<string, unknown> | null;
  classPrices?: Record<string, number> | undefined;
  seats: EventSeatStatus[];
}

export interface VenueHallSummary {
  id: string;
  name: string;
  capacity: number;
  turnaroundMinutes: number;
  layoutVersion: number;
  layout: Record<string, unknown>;
}

export interface VenueSummary {
  id: string;
  name: string;
  city: string;
  address: string;
  venueType: string;
  facilities: string[];
  halls: VenueHallSummary[];
}

export interface ShowtimeSummary {
  id: string;
  eventCode: string;
  dateTime: string;
  venue: string;
  ticketPriceMinor: number;
  seatsAvailable: number;
  totalCapacity: number;
  bookingMode?: BookingMode | undefined;
  durationMinutes?: number | null | undefined;
}

export interface SeatHoldDetails {
  id: string;
  eventId: string;
  quantity: number;
  seatIds: string[];
  status: 'ACTIVE' | 'EXPIRED' | 'RELEASED' | 'CONSUMED';
  totalTicketPriceMinor: string;
  expiresAt: string;
}

export interface FoodProductSummary {
  id: string;
  venueId: string | null;
  eventId: string | null;
  name: string;
  category: string;
  description: string | null;
  imageUrl: string | null;
  priceMinor: number;
  stockAvailable: number;
  isActive: boolean;
}

export interface CouponSummary {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: number;
  minOrderMinor: string;
  maxDiscountMinor: string | null;
  eventId: string | null;
  category: string | null;
  startsAt: string;
  expiresAt: string;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number;
  isActive: boolean;
}

export interface IssuedTicketSummary {
  id: string;
  ticketCode: string;
  bookingId: string;
  eventId: string;
  seatId: string | null;
  seatClass: string;
  priceMinor: number;
  status: string;
  qrToken: string;
  checkedInAt: string | null;
}

export interface CommercialOrderSummary {
  id: string;
  eventId: string;
  bookingId: string | null;
  ticketQuantity: number;
  ticketSubtotalMinor: string;
  addonSubtotalMinor: string;
  convenienceFeeMinor: string;
  discountMinor: string;
  finalTotalMinor: string;
  couponCode: string | null;
  status: string;
  paymentStatus: string;
  addons: Array<{
    productId: string;
    productName: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: string;
  }>;
}
