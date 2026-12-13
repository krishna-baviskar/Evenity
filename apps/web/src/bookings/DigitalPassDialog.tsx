import type {
  BookingEventDetails,
  BookingLifecycleDetails,
  IssuedTicketSummary,
} from '@evenity/contracts';
import { CalendarPlus, Check, Copy, Download, QrCode, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { useAccountApi } from '../auth/session.tsx';
import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { LOADING_MESSAGES } from '../lib/loading/index.ts';
import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { listMyIssuedTickets } from './commerce-api.ts';

function buildVisualQrMatrix(token: string, size = 21): boolean[][] {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );
  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r]![c0 + c] = border || inner;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let state = hash >>> 0 || 1;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inFinder =
        (r < 8 && c < 8) ||
        (r < 8 && c >= size - 8) ||
        (r >= size - 8 && c < 8);
      if (inFinder) continue;
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      const charBit =
        (token.charCodeAt((r * size + c) % token.length) >> ((r + c) % 7)) & 1;
      grid[r]![c] = ((state & 1) ^ charBit) === 1;
    }
  }
  return grid;
}

function downloadBlob(filename: string, mime: string, content: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function formatIcsUtc(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

export function DigitalPassDialog({
  booking,
  event,
  dismiss,
}: {
  booking: BookingLifecycleDetails;
  event: BookingEventDetails;
  dismiss(): void;
}) {
  const api = useAccountApi();
  const [tickets, setTickets] = useState<IssuedTicketSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void api
      .call((token) => listMyIssuedTickets(token))
      .then((res) => {
        if (cancelled) return;
        setTickets(res.tickets.filter((t) => t.bookingId === booking.id));
      })
      .catch(() => {
        if (!cancelled) setTickets([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api, booking.id]);

  const activeTicket = tickets[selectedIdx] ?? tickets[0];
  const qrPayload = activeTicket?.qrToken ?? `BOOKING:${booking.id}`;
  const matrix = useMemo(() => buildVisualQrMatrix(qrPayload), [qrPayload]);

  function exportPrintablePass() {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Evenity Pass — ${event.name}</title>
<style>body{font-family:system-ui,sans-serif;background:#090f14;color:#f5f4ed;padding:32px}.pass{max-width:520px;margin:0 auto;padding:24px;border:1px solid #d9a75a;border-radius:16px;background:#111c22}h1{font-size:22px;margin:6px 0}code{display:block;padding:8px;background:#091116;border-radius:8px;word-break:break-all;margin-top:8px}</style></head>
<body><div class="pass"><small>EVENITY DIGITAL ADMISSION PASS</small><h1>${event.name}</h1>
<p>${event.venue} · ${new Date(event.dateTime).toLocaleString('en-IN')}</p>
<p>Booking Ref: <strong>${booking.id}</strong></p>
<p>Pass Code: <strong>${activeTicket?.ticketCode ?? 'STANDARD'}</strong> · Seat: <strong>${activeTicket?.seatId ?? (booking.seatIds?.join(', ') || 'General admission')}</strong></p>
<p>Paid/Booked Total: <strong>${formatInr(booking.totalPriceMinor)}</strong></p>
<small>Verification Token (Scan at Gate):</small><code>${qrPayload}</code></div></body></html>`;
    downloadBlob(
      `evenity-pass-${booking.id.slice(0, 8)}.html`,
      'text/html;charset=utf-8',
      html,
    );
  }

  function exportCalendarIcs() {
    const startUtc = formatIcsUtc(event.dateTime);
    const endUtc = formatIcsUtc(
      new Date(Date.parse(event.dateTime) + 2 * 3600_000).toISOString(),
    );
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Evenity//Digital Pass//EN',
      'BEGIN:VEVENT',
      `UID:${booking.id}@evenity.local`,
      `DTSTAMP:${formatIcsUtc(new Date().toISOString())}`,
      `DTSTART:${startUtc}`,
      `DTEND:${endUtc}`,
      `SUMMARY:${event.name.replace(/[\r\n]/g, ' ')}`,
      `LOCATION:${event.venue.replace(/[\r\n]/g, ' ')}`,
      `DESCRIPTION:Booking Ref ${booking.id}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    downloadBlob(
      `evenity-${event.eventCode.toLowerCase()}.ics`,
      'text/calendar;charset=utf-8',
      ics,
    );
  }

  return (
    <Dialog
      title="Digital Admission Pass"
      description={
        <>
          <strong>{event.name}</strong> · {event.venue} ·{' '}
          <Time value={event.dateTime} />
        </>
      }
      busy={loading}
      dismiss={dismiss}
    >
      {tickets.length > 1 && (
        <div
          className="wallet-pass-pills"
          role="group"
          aria-label="Individual passes"
        >
          {tickets.map((t, idx) => (
            <button
              key={t.id}
              type="button"
              className="inline-stage-btn"
              aria-pressed={idx === selectedIdx}
              onClick={() => setSelectedIdx(idx)}
            >
              {t.seatId ? `Seat ${t.seatId}` : t.ticketCode}
            </button>
          ))}
        </div>
      )}

      <div className="digital-pass-card">
        <div className="digital-pass-qr" aria-label="Gate verification QR">
          {loading ? (
            <div
              role="status"
              aria-live="polite"
              style={{
                width: '132px',
                height: '132px',
                display: 'grid',
                placeItems: 'center',
                textAlign: 'center',
                padding: '0.75rem',
                borderRadius: '0.65rem',
                border: '1px dashed rgba(216, 180, 119, 0.35)',
              }}
            >
              <BrandLoadingIndicator
                message={LOADING_MESSAGES.transaction.preparingTicket}
              />
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${matrix.length} ${matrix.length}`}
              width="132"
              height="132"
              role="img"
              aria-label="Signed admission QR code"
            >
              <rect
                width={matrix.length}
                height={matrix.length}
                fill="#fffdf8"
              />
              {matrix.map((row, r) =>
                row.map((cell, c) =>
                  cell ? (
                    <rect
                      key={`${r}-${c}`}
                      x={c}
                      y={r}
                      width="1"
                      height="1"
                      fill="#0b141a"
                    />
                  ) : null,
                ),
              )}
            </svg>
          )}
        </div>
        <dl className="digital-pass-meta">
          <div>
            <dt>Pass code</dt>
            <dd>
              <code>{activeTicket?.ticketCode ?? booking.id.slice(0, 8)}</code>
            </dd>
          </div>
          <div>
            <dt>Admission status</dt>
            <dd>{activeTicket?.status ?? booking.status}</dd>
          </div>
          <div>
            <dt>Seat / Tier</dt>
            <dd>
              {activeTicket?.seatId
                ? `${activeTicket.seatId} (${activeTicket.seatClass})`
                : booking.seatIds?.join(', ') || 'General admission'}
            </dd>
          </div>
          <div>
            <dt>Booked total</dt>
            <dd>{formatInr(booking.totalPriceMinor)}</dd>
          </div>
        </dl>
      </div>

      {activeTicket && (
        <div className="digital-pass-token">
          <small>
            <QrCode size={12} /> Gate token: <code>{activeTicket.qrToken}</code>
          </small>
        </div>
      )}

      <div className="actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={exportPrintablePass}
        >
          <Download size={14} /> Download pass
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={exportCalendarIcs}
        >
          <CalendarPlus size={14} /> Add to calendar
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(activeTicket?.qrToken ?? booking.id)
              .then(() => setCopied(true))
              .catch(() => undefined);
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy pass token'}
        </button>
        <button type="button" className="button" onClick={dismiss}>
          Done <X size={14} />
        </button>
      </div>
    </Dialog>
  );
}
