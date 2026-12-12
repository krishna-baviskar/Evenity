import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.ts';

function deriveHmacKey(key: Uint8Array, purpose: string): Buffer {
  return createHmac('sha256', Buffer.from(key)).update(purpose).digest();
}

export function signPaymentVerification(
  jwtKey: Uint8Array,
  providerOrderId: string,
  providerPaymentId: string,
): string {
  const secret = deriveHmacKey(jwtKey, 'evenity-sandbox-payment-v1');
  return createHmac('sha256', secret)
    .update(`${providerOrderId}|${providerPaymentId}`)
    .digest('hex');
}

export function verifyPaymentVerification(
  jwtKey: Uint8Array,
  providerOrderId: string,
  providerPaymentId: string,
  signature: string,
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = signPaymentVerification(
    jwtKey,
    providerOrderId,
    providerPaymentId,
  );
  return timingSafeEqual(
    Buffer.from(expected, 'hex'),
    Buffer.from(signature.toLowerCase(), 'hex'),
  );
}

export function signWebhookPayload(
  jwtKey: Uint8Array,
  rawPayloadJson: string,
): string {
  const secret = deriveHmacKey(jwtKey, 'evenity-sandbox-webhook-v1');
  return createHmac('sha256', secret).update(rawPayloadJson).digest('hex');
}

export function verifyWebhookSignature(
  jwtKey: Uint8Array,
  rawPayloadJson: string,
  signature: string,
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = signWebhookPayload(jwtKey, rawPayloadJson);
  return timingSafeEqual(
    Buffer.from(expected, 'hex'),
    Buffer.from(signature.toLowerCase(), 'hex'),
  );
}

export function signTicketQrToken(
  jwtKey: Uint8Array,
  ticketId: string,
  eventId: string,
): string {
  const secret = deriveHmacKey(jwtKey, 'evenity-ticket-qr-v1');
  const payload = `ev1.${ticketId}.${eventId}`;
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyTicketQrToken(
  jwtKey: Uint8Array,
  qrToken: string,
): { ticketId: string; eventId: string } | null {
  const parts = qrToken.trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'ev1') return null;
  const [, ticketId, eventId, suppliedSig] = parts;
  if (!ticketId || !eventId || !suppliedSig) return null;

  const secret = deriveHmacKey(jwtKey, 'evenity-ticket-qr-v1');
  const expectedSig = createHmac('sha256', secret)
    .update(`ev1.${ticketId}.${eventId}`)
    .digest('base64url');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(suppliedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { ticketId, eventId };
}

export async function issueTicketsForBooking(
  tx: Prisma.TransactionClient,
  jwtKey: Uint8Array,
  input: {
    bookingId: string;
    eventId: string;
    userId: string;
    createdAt: Date;
    seats: ReadonlyArray<{
      seatId: string | null;
      seatClass: string;
      priceMinor: number;
    }>;
  },
) {
  for (const item of input.seats) {
    const suffix = randomBytes(4).toString('hex').toUpperCase();
    const ticketCode = `EVT-${suffix}`;
    const created = await tx.issuedTicket.create({
      data: {
        bookingId: input.bookingId,
        eventId: input.eventId,
        userId: input.userId,
        ticketCode,
        seatId: item.seatId,
        seatClass: item.seatClass,
        priceMinor: item.priceMinor,
        status: 'VALID',
        qrToken: 'pending',
        createdAt: input.createdAt,
      },
      select: { id: true },
    });
    const qrToken = signTicketQrToken(jwtKey, created.id, input.eventId);
    await tx.issuedTicket.update({
      where: { id: created.id },
      data: { qrToken },
    });
  }
}
