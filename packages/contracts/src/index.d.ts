export interface HealthResponse {
  status: 'ok';
}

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
>;

export interface EventDetails extends EventCreationInput {
  id: string;
  totalCapacity: number;
  createdAt: string;
  updatedAt: string;
}

export interface EventResponse {
  event: EventDetails;
}

export interface EventListResponse {
  events: EventDetails[];
}

export interface EventSearchInput {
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
}

export interface AddSeatsInput {
  seats: number;
}

export interface BookingDetails extends BookingInput {
  id: string;
  eventId: string;
  unitPriceMinor: number;
  totalPriceMinor: string;
  currency: string;
  bookedAt: string;
  status: 'CONFIRMED' | 'CANCELLED';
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
