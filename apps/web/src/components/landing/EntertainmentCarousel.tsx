import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Clapperboard,
  Drama,
  Laugh,
  Mic,
  Music,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { resolveLandingAssetUrl } from '../../lib/landing/scrollMapping.ts';

const CATEGORIES = [
  {
    slug: 'cinema',
    name: 'Cinema',
    description:
      'Beyond the screen. Discover immersive screenings and explore the auditorium before taking your seat.',
    image: 'programme/cinema.jpg',
    icon: Clapperboard,
  },
  {
    slug: 'concert',
    name: 'Concerts',
    description:
      'Feel every beat. Explore live music experiences and discover the viewing position that suits you.',
    image: 'programme/concert.jpg',
    icon: Music,
  },
  {
    slug: 'theatre',
    name: 'Theatre',
    description:
      'Stories come alive. Step inside elegant performance spaces and find your preferred perspective.',
    image: 'programme/theatre.jpg',
    icon: Drama,
  },
  {
    slug: 'comedy',
    name: 'Comedy',
    description:
      'Make room for laughter. Explore intimate comedy venues and live stand-up experiences.',
    image: 'programme/comedy.webp',
    icon: Laugh,
  },
  {
    slug: 'musical',
    name: 'Musicals',
    description:
      'Where every note becomes a moment. Discover musical performances and expressive stage environments.',
    image: 'programme/musicals.webp',
    icon: Sparkles,
  },
  {
    slug: 'conference',
    name: 'Conferences',
    description:
      'Where ideas meet. Explore professional event spaces, keynote experiences and organized gatherings.',
    image: 'programme/conference.jpg',
    icon: Mic,
  },
] as const;

export function EntertainmentCarousel() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  const updateBounds = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 8);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    updateBounds();
    el.addEventListener('scroll', updateBounds, { passive: true });
    window.addEventListener('resize', updateBounds, { passive: true });
    return () => {
      el.removeEventListener('scroll', updateBounds);
      window.removeEventListener('resize', updateBounds);
    };
  }, [updateBounds]);

  const scrollByCard = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const firstCard = el.querySelector<HTMLElement>('.ev-category-card');
    const step = firstCard ? firstCard.offsetWidth + 20 : 340;
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <section
      id="categories-section"
      tabIndex={-1}
      className="ev-section ev-categories-section"
      aria-labelledby="ev-categories-heading"
    >
      <div className="ev-container">
        <div className="ev-section-head-split">
          <div className="ev-section-header">
            <p className="ev-eyebrow">EXPLORE YOUR WORLD</p>
            <h2 id="ev-categories-heading" className="ev-section-title">
              An experience for every occasion.
            </h2>
            <p className="ev-section-lead">
              From the excitement of live performances to the immersive
              atmosphere of cinema, discover entertainment designed around the
              moments that matter.
            </p>
          </div>

          <div
            className="ev-carousel-controls"
            aria-label="Category carousel controls"
          >
            <button
              type="button"
              className="ev-icon-btn ev-carousel-btn"
              aria-label="Previous entertainment categories"
              disabled={!canPrev}
              onClick={() => scrollByCard(-1)}
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ev-icon-btn ev-carousel-btn"
              aria-label="Next entertainment categories"
              disabled={!canNext}
              onClick={() => scrollByCard(1)}
            >
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          ref={trackRef}
          className="ev-category-carousel"
          role="region"
          aria-label="Entertainment categories"
        >
          {CATEGORIES.map(({ slug, name, description, image, icon: Icon }) => (
            <Link
              key={slug}
              to={`/events?category=${slug}`}
              className="ev-category-card"
              data-category={slug}
            >
              <div className="ev-category-media">
                <img
                  src={resolveLandingAssetUrl(image)}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                />
                <div className="ev-category-media-scrim" aria-hidden="true" />
                <span className="ev-category-icon-badge" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span className="ev-category-arrow" aria-hidden="true">
                  <ArrowUpRight size={18} />
                </span>
              </div>

              <div className="ev-category-body">
                <h3 className="ev-category-name">{name}</h3>
                <p className="ev-category-desc">{description}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
