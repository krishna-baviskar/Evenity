import {
  Accessibility,
  Database,
  Lock,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

const RELIABILITY_PILLARS = [
  {
    title: 'Reliable reservations',
    description:
      'Booking operations lock the active event record, validate start times and current seat availability, and use transactional data management.',
    icon: ShieldCheck,
  },
  {
    title: 'Consistent inventory',
    description:
      'Customer reservations and eligible pre-show cancellations update associated seat availability atomically while preserving original booking-time prices.',
    icon: RefreshCw,
  },
  {
    title: 'Secure account access',
    description:
      'Passwords are hashed with Argon2id, bearer tokens are verified on protected API routes, and customers and administrators use separate authorized workspaces.',
    icon: Lock,
  },
  {
    title: 'Persistent data',
    description:
      'Events, auditorium layouts, temporary seat holds and personal reservation records are stored in PostgreSQL through structured migrations.',
    icon: Database,
  },
  {
    title: 'Responsive experience',
    description:
      'Navigation, discovery, booking controls and venue views adapt across desktop widescreen, tablet and mobile portrait viewports.',
    icon: MonitorSmartphone,
  },
  {
    title: 'Accessible alternatives',
    description:
      'Essential discovery, seat selection and reservation management remain operable by keyboard, with reduced motion and without WebGL support.',
    icon: Accessibility,
  },
] as const;

export function ReliabilitySection() {
  return (
    <section
      id="reliability"
      className="ev-section ev-reliability-section"
      aria-labelledby="ev-reliability-heading"
    >
      <div className="ev-container">
        <header className="ev-section-header">
          <p className="ev-eyebrow">ENGINEERING &amp; RELIABILITY</p>
          <h2 id="ev-reliability-heading" className="ev-section-title">
            Beautiful experiences.{' '}
            <span className="ev-gold-accent">Reliable foundations.</span>
          </h2>
          <p className="ev-section-lead">
            Beneath its spatial interface, Evenity enforces strict server-side
            validation, row-locked PostgreSQL transactions and progressive
            accessibility fallbacks.
          </p>
        </header>

        <div className="ev-reliability-grid">
          {RELIABILITY_PILLARS.map(({ title, description, icon: Icon }) => (
            <article key={title} className="ev-reliability-card">
              <span className="ev-reliability-icon" aria-hidden="true">
                <Icon size={20} />
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
