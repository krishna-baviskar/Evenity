import { Bell, CheckCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';

import { useAccountApi } from '../auth/session.tsx';
import { request } from '../lib/http.ts';

const notificationsSchema = z.object({
  unreadCount: z.int().min(0),
  notifications: z.array(
    z.object({
      id: z.uuid(),
      type: z.string(),
      title: z.string(),
      body: z.string(),
      href: z.string().nullable(),
      readAt: z.iso.datetime().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export function NotificationBell({
  open,
  onToggle,
  onClose,
}: {
  open: boolean;
  onToggle(): void;
  onClose(): void;
}) {
  const api = useAccountApi();
  const [data, setData] = useState<z.output<typeof notificationsSchema>>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void api
      .call((token) =>
        request('/notifications', 200, notificationsSchema, { token }),
      )
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [api, open]);

  async function markAllRead() {
    setBusy(true);
    try {
      await api.call((token) =>
        request(
          '/notifications/read-all',
          200,
          z.object({ unreadCount: z.int() }),
          { token, method: 'POST', body: {} },
        ),
      );
      setData((prev) =>
        prev
          ? {
              unreadCount: 0,
              notifications: prev.notifications.map((n) => ({
                ...n,
                readAt: n.readAt ?? new Date().toISOString(),
              })),
            }
          : prev,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="customer-tool"
        aria-label="Notifications"
        title="Notifications"
        aria-expanded={open}
        onClick={onToggle}
      >
        <Bell />
        {data && data.unreadCount > 0 && (
          <span className="nav-unread-dot">{data.unreadCount}</span>
        )}
      </button>
      {open && (
        <section
          className="customer-menu notification-popover"
          aria-label="Notifications"
        >
          <div className="notification-head">
            <h2>Notifications</h2>
            {data && data.unreadCount > 0 && (
              <button
                type="button"
                className="inline-stage-btn"
                disabled={busy}
                onClick={() => void markAllRead()}
              >
                <CheckCheck size={12} /> Mark all read
              </button>
            )}
          </div>
          {!data ? (
            <p className="notification-empty">Loading notifications…</p>
          ) : data.notifications.length === 0 ? (
            <p className="notification-empty">No notifications yet.</p>
          ) : (
            <ul className="notification-list">
              {data.notifications.slice(0, 8).map((item) => (
                <li
                  key={item.id}
                  data-unread={item.readAt === null ? 'true' : undefined}
                >
                  <strong>{item.title}</strong>
                  <small>{item.body}</small>
                  {item.href && (
                    <Link to={item.href} onClick={onClose}>
                      Open →
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
