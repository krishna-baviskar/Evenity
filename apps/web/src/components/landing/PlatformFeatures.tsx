import { Compass, Eye, ShieldCheck, Sparkles, TicketCheck } from 'lucide-react';

const CAPABILITY_GROUPS = [
  {
    index: '01',
    title: 'Discover',
    lead: 'Find the experiences that match your interests, schedule and preferences.',
    icon: Compass,
    items: [
      'Cinema, concert, theatre, comedy, musical & conference discovery',
      'Combined search by event name, venue, city and event code',
      'Date-range, price-range and category filtering',
      'Featured highlights, saved favourites and scheduled showtimes',
    ],
  },
  {
    index: '02',
    title: 'Explore',
    lead: 'Step inside a virtual venue before making your reservation.',
    icon: Eye,
    items: [
      'Interactive 3D venue exploration right in the browser',
      'Architectural auditorium layouts across venue types',
      'Orbit camera navigation and spatial seating inspection',
      'Simulated first-person seat viewpoints and live preview window',
    ],
  },
  {
    index: '03',
    title: 'Choose',
    lead: 'Choose your seat with greater confidence, not guesswork.',
    icon: Sparkles,
    items: [
      'Assigned numbered seating and general-admission modes',
      'Heuristic geometry-based viewing-quality estimates',
      'Side-by-side two-seat geometric viewpoint comparison',
      'Smart Seat Finder for contiguous adjacent group seating',
    ],
  },
  {
    index: '04',
    title: 'Reserve',
    lead: 'Reserve tickets through a unified booking experience designed to protect inventory and provide clear confirmation.',
    icon: ShieldCheck,
    items: [
      'Server-validated ticket quantities and real-time seat availability',
      '5-minute server-clocked temporary seat holds during checkout',
      'Exact minor-unit INR pricing with optional food add-ons and coupons',
      'Row-locked PostgreSQL confirmation and uncertain-network reconciliation',
    ],
  },
  {
    index: '05',
    title: 'Manage',
    lead: 'Keep your entertainment plans organized in one place.',
    icon: TicketCheck,
    items: [
      'Personal booking wallet with preserved booking-time prices',
      'Signed digital reservation passes, printable view and .ics calendar export',
      'Assigned seat records with post-booking 3D auditorium view',
      'Eligible pre-show cancellations that release inventory atomically',
    ],
  },
] as const;

export function PlatformFeatures() {
  return (
    <section
      id="features"
      className="ev-section ev-features-section"
      aria-labelledby="ev-features-heading"
    >
      <div className="ev-container">
        <div className="ev-features-editorial-grid">
          <div className="ev-features-sticky-intro">
            <p className="ev-eyebrow">COMPLETE PLATFORM</p>
            <h2 id="ev-features-heading" className="ev-section-title">
              Everything you need to{' '}
              <span className="ev-gold-accent">go live.</span>
            </h2>
            <p className="ev-section-lead">
              Evenity unifies event discovery, spatial 3D venue inspection,
              intelligent seat selection and transactional ticket management in
              one cohesive architecture.
            </p>
          </div>

          <div className="ev-features-pillars">
            {CAPABILITY_GROUPS.map(
              ({ index, title, lead, icon: Icon, items }) => (
                <article key={title} className="ev-feature-pillar">
                  <div className="ev-pillar-top">
                    <span className="ev-pillar-index">{index}</span>
                    <span className="ev-pillar-icon" aria-hidden="true">
                      <Icon size={20} />
                    </span>
                  </div>
                  <div className="ev-pillar-content">
                    <h3>{title}</h3>
                    <p className="ev-pillar-lead">{lead}</p>
                    <ul className="ev-pillar-list">
                      {items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </article>
              ),
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
