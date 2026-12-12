export interface HealthResponse {
  status: 'ok';
}

export type BookingMode = 'GENERAL_ADMISSION' | 'ASSIGNED_SEATING';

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
}

export interface EventResponse {
  event: EventDetails;
}

export interface EventListResponse {
  events: EventDetails[];
}

export interface EventSearchInput {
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
  seats: EventSeatStatus[];
}
