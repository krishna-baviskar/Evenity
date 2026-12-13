import { randomUUID } from 'node:crypto';

import type { ErrorRequestHandler, Response } from 'express';

import {
  AccountDisabled,
  AccountLinkingRequired,
  AdminGoogleLinkingForbidden,
  AuthenticationRequired,
  EmailConflict,
  GoogleAuthNotConfigured,
  InsufficientPermissions,
  InvalidCredentials,
  InvalidGoogleCredential,
  InvalidGoogleOrigin,
  RateLimitExceeded,
} from '../auth/errors.ts';
import {
  BookingAlreadyCancelled,
  BookingCancellationNotAllowed,
  BookingNotFound,
  EventAlreadyStarted,
  HoldExpired,
  HoldLimitExceeded,
  HoldNotFound,
  InsufficientSeats,
  SeatUnavailable,
} from '../bookings/errors.ts';
import {
  CouponCodeConflict,
  CouponNotEligible,
  DemonstrationPaymentBlocked,
  InsufficientStock,
  InvalidPaymentSignature,
  OrderNotFound,
  PaymentNotFound,
  ReviewConflict,
  ReviewNotEligible,
  TicketAlreadyCheckedIn,
  TicketInvalid,
} from '../commerce/errors.ts';
import {
  EventCodeConflict,
  EventHasActiveBookings,
  EventNotFound,
  InventoryLimitExceeded,
  ShowtimeOverlap,
  VenueNotFound,
} from '../events/errors.ts';

export class InvalidRequest extends Error {}

function logInternalError(): string {
  const requestId = randomUUID();
  console.error('Unhandled API error', { requestId });
  return requestId;
}

function sendApiError(
  response: Response,
  status: number,
  code: string,
  message: string,
) {
  response.status(status).json({ error: { code, message } });
}

export const handleApiError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    logInternalError();
    next(new Error('An unexpected error occurred.'));
    return;
  }

  if (error instanceof InvalidRequest) {
    sendApiError(response, 400, 'INVALID_INPUT', error.message);
    return;
  }

  if (error instanceof URIError && 'status' in error && error.status === 400) {
    sendApiError(
      response,
      400,
      'INVALID_INPUT',
      'Provide a valid request path.',
    );
    return;
  }

  if (error instanceof EmailConflict) {
    sendApiError(
      response,
      409,
      'EMAIL_CONFLICT',
      'An account with this email already exists.',
    );
    return;
  }

  if (error instanceof EventCodeConflict) {
    sendApiError(
      response,
      409,
      'EVENT_CODE_CONFLICT',
      'An event with this code already exists.',
    );
    return;
  }

  if (error instanceof EventNotFound) {
    sendApiError(response, 404, 'EVENT_NOT_FOUND', 'Event not found.');
    return;
  }

  if (error instanceof VenueNotFound) {
    sendApiError(response, 404, 'VENUE_NOT_FOUND', 'Venue or hall not found.');
    return;
  }

  if (error instanceof ShowtimeOverlap) {
    sendApiError(
      response,
      409,
      'SHOWTIME_OVERLAP',
      'Another performance is already scheduled in this hall during that window.',
    );
    return;
  }

  if (error instanceof HoldNotFound) {
    sendApiError(response, 404, 'HOLD_NOT_FOUND', 'Seat hold not found.');
    return;
  }

  if (error instanceof HoldExpired) {
    sendApiError(
      response,
      409,
      'HOLD_EXPIRED',
      'Your temporary seat hold has expired.',
    );
    return;
  }

  if (error instanceof HoldLimitExceeded) {
    sendApiError(
      response,
      429,
      'HOLD_LIMIT_EXCEEDED',
      'Too many active seat holds for this performance.',
    );
    return;
  }

  if (error instanceof InsufficientStock) {
    sendApiError(
      response,
      409,
      'INSUFFICIENT_STOCK',
      'Requested food and beverage stock is unavailable.',
    );
    return;
  }

  if (error instanceof CouponNotEligible) {
    sendApiError(
      response,
      409,
      'COUPON_NOT_ELIGIBLE',
      'This promotional code is invalid, expired, or not eligible for this order.',
    );
    return;
  }

  if (error instanceof CouponCodeConflict) {
    sendApiError(
      response,
      409,
      'COUPON_CODE_CONFLICT',
      'A promotional offer with this code already exists.',
    );
    return;
  }

  if (error instanceof OrderNotFound) {
    sendApiError(response, 404, 'ORDER_NOT_FOUND', 'Order not found.');
    return;
  }

  if (error instanceof PaymentNotFound) {
    sendApiError(response, 404, 'PAYMENT_NOT_FOUND', 'Payment not found.');
    return;
  }

  if (error instanceof InvalidPaymentSignature) {
    sendApiError(
      response,
      400,
      'INVALID_PAYMENT_SIGNATURE',
      'Payment verification signature is invalid.',
    );
    return;
  }

  if (error instanceof TicketInvalid) {
    sendApiError(
      response,
      400,
      'TICKET_INVALID',
      'This ticket is invalid, cancelled, or not eligible for admission.',
    );
    return;
  }

  if (error instanceof TicketAlreadyCheckedIn) {
    sendApiError(
      response,
      409,
      'TICKET_ALREADY_CHECKED_IN',
      'This ticket has already been checked in.',
    );
    return;
  }

  if (error instanceof ReviewConflict) {
    sendApiError(
      response,
      409,
      'REVIEW_ALREADY_SUBMITTED',
      'You have already reviewed this event.',
    );
    return;
  }

  if (error instanceof ReviewNotEligible) {
    sendApiError(
      response,
      403,
      'REVIEW_NOT_ELIGIBLE',
      'A confirmed booking on this event is required to submit a verified review.',
    );
    return;
  }

  if (error instanceof DemonstrationPaymentBlocked) {
    sendApiError(
      response,
      403,
      'DEMONSTRATION_PAYMENT_BLOCKED',
      'Live commercial payments are blocked for simulated demonstration events.',
    );
    return;
  }

  if (error instanceof BookingNotFound) {
    sendApiError(response, 404, 'BOOKING_NOT_FOUND', 'Booking not found.');
    return;
  }

  if (error instanceof BookingAlreadyCancelled) {
    sendApiError(
      response,
      409,
      'BOOKING_ALREADY_CANCELLED',
      'The booking has already been cancelled.',
    );
    return;
  }

  if (error instanceof BookingCancellationNotAllowed) {
    sendApiError(
      response,
      409,
      'BOOKING_CANCELLATION_NOT_ALLOWED',
      'The event is no longer available for cancellation.',
    );
    return;
  }

  if (error instanceof EventAlreadyStarted) {
    sendApiError(
      response,
      409,
      'EVENT_ALREADY_STARTED',
      'The event has already started.',
    );
    return;
  }

  if (error instanceof InsufficientSeats) {
    sendApiError(
      response,
      409,
      'INSUFFICIENT_SEATS',
      'The requested tickets exceed the available seats.',
    );
    return;
  }

  if (error instanceof SeatUnavailable) {
    sendApiError(
      response,
      409,
      'SEAT_UNAVAILABLE',
      'One or more selected seats are already reserved.',
    );
    return;
  }

  if (error instanceof InventoryLimitExceeded) {
    sendApiError(
      response,
      409,
      'INVENTORY_LIMIT_EXCEEDED',
      'The seat addition exceeds the event capacity limit.',
    );
    return;
  }

  if (error instanceof EventHasActiveBookings) {
    sendApiError(
      response,
      409,
      'EVENT_HAS_ACTIVE_BOOKINGS',
      'The event has confirmed bookings.',
    );
    return;
  }

  if (error instanceof InvalidCredentials) {
    sendApiError(
      response,
      401,
      'INVALID_CREDENTIALS',
      'Invalid email or password.',
    );
    return;
  }

  if (error instanceof AuthenticationRequired) {
    response.set('WWW-Authenticate', 'Bearer');
    sendApiError(
      response,
      401,
      'AUTHENTICATION_REQUIRED',
      'A valid bearer token is required.',
    );
    return;
  }

  if (error instanceof InsufficientPermissions) {
    sendApiError(
      response,
      403,
      'INSUFFICIENT_PERMISSIONS',
      'You do not have permission to perform this operation.',
    );
    return;
  }

  if (error instanceof RateLimitExceeded) {
    sendApiError(
      response,
      429,
      'RATE_LIMIT_EXCEEDED',
      'Too many authentication attempts. Try again later.',
    );
    return;
  }

  if (error instanceof GoogleAuthNotConfigured) {
    sendApiError(
      response,
      503,
      'GOOGLE_AUTH_NOT_CONFIGURED',
      'Continue with Google is not configured on this server.',
    );
    return;
  }

  if (error instanceof InvalidGoogleCredential) {
    sendApiError(
      response,
      401,
      'INVALID_GOOGLE_CREDENTIAL',
      'Google authentication failed verification. Please try again.',
    );
    return;
  }

  if (error instanceof InvalidGoogleOrigin) {
    sendApiError(
      response,
      403,
      'INVALID_ORIGIN',
      'Cross-origin authentication requests are not permitted.',
    );
    return;
  }

  if (error instanceof AccountDisabled) {
    sendApiError(
      response,
      403,
      'ACCOUNT_DISABLED',
      'This account has been disabled.',
    );
    return;
  }

  if (error instanceof AccountLinkingRequired) {
    sendApiError(
      response,
      409,
      'ACCOUNT_LINKING_REQUIRED',
      'An Evenity account with this email already exists. Sign in with your email and password instead.',
    );
    return;
  }

  if (error instanceof AdminGoogleLinkingForbidden) {
    sendApiError(
      response,
      403,
      'ADMIN_GOOGLE_LINK_FORBIDDEN',
      'Administrator accounts cannot be linked or accessed through Google Sign-In.',
    );
    return;
  }

  const parserError =
    error instanceof Error && 'type' in error ? error.type : undefined;
  if (parserError === 'entity.parse.failed') {
    sendApiError(response, 400, 'INVALID_JSON', 'Provide a JSON object.');
    return;
  }
  if (parserError === 'entity.too.large') {
    sendApiError(
      response,
      413,
      'BODY_TOO_LARGE',
      error instanceof Error &&
        'limit' in error &&
        typeof error.limit === 'number'
        ? 'Request body exceeds ' + error.limit / 1024 + ' KiB.'
        : 'Request body exceeds the size limit.',
    );
    return;
  }

  response.set('X-Request-ID', logInternalError());
  sendApiError(
    response,
    500,
    'INTERNAL_ERROR',
    'An unexpected error occurred.',
  );
};
