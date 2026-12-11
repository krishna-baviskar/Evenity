import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Drama,
  Mic,
  Music,
  Search,
  ShieldCheck,
  Ticket,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { useAuth } from './auth/session.tsx';

const experiences = [
  { category: 'concert', title: 'Concerts', icon: Music },
  { category: 'sports', title: 'Sports', icon: Trophy },
  { category: 'conference', title: 'Conferences', icon: Mic },
  { category: 'theatre', title: 'Theatre', icon: Drama },
];

const journey = [
  {
    title: 'Find your event',
    copy: 'Browse upcoming shows and narrow by date, venue or price.',
    icon: Search,
  },
  {
    title: 'Choose your tickets',
    copy: 'Select a quantity, review the amount and confirm your reservation.',
    icon: Ticket,
  },
  {
    title: 'Open your wallet',
    copy: 'Find your booking reference and manage tickets before the event starts.',
    icon: CalendarDays,
  },
];

export default function LandingPage() {
  const { session } = useAuth();
  return (
    <div className="landing">
      <section className="hero" data-scene="arena-entrance">
        <div className="hero-art" aria-hidden="true">
          <div className="stage-floor" />
          <div className="stage-halo" />
          <div className="stage-entry">
            <div className="stage-light" />
          </div>
        </div>
        <div className="hero-copy">
          <p className="eyebrow">Go Beyond. Go Live.</p>
          <h1>
            Don’t just book it. <span>Experience it.</span>
          </h1>
          <p>
            From the first click to the final ticket, step into a new way to
            experience live events.
          </p>
          <div className="actions">
            <Link className="button" to="/events">
              Discover events <ArrowRight size={19} aria-hidden="true" />
            </Link>
            {!session && (
              <Link className="button button-secondary" to="/register">
                Create an account
              </Link>
            )}
          </div>
        </div>
      </section>

      <section
        className="landing-section"
        aria-labelledby="experiences-heading"
      >
        <header className="page-heading">
          <h2 id="experiences-heading">Find your kind of live</h2>
        </header>
        <div className="experience-grid">
          {experiences.map(({ category, title, icon: Icon }) => (
            <Link
              key={category}
              className="experience-card"
              data-category={category}
              data-scene={category}
              to={'/events?category=' + category}
              aria-label={title}
            >
              <Icon size={29} aria-hidden="true" />
              <strong>{title}</strong>
              <ArrowUpRight
                className="experience-arrow"
                size={18}
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>

      <section className="landing-section" aria-labelledby="journey-heading">
        <header className="page-heading">
          <h2 id="journey-heading">How booking works</h2>
        </header>
        <div className="journey-grid">
          {journey.map(({ title, copy, icon: Icon }) => (
            <div key={title} className="journey-card">
              <Icon size={23} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{copy}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="reliability" aria-labelledby="reliability-heading">
        <ShieldCheck size={32} aria-hidden="true" />
        <div>
          <h2 id="reliability-heading">Know where your booking stands</h2>
          <ul>
            <li>Availability checked at confirmation</li>
            <li>Your original price stays on your ticket</li>
            <li>Eligible cancellations release seats back to discovery</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
