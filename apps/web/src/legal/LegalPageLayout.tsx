import { ArrowLeft, ChevronDown } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';

import { LandingFooter } from '../components/landing/LandingFooter.tsx';
import { LandingNavigation } from '../components/landing/LandingNavigation.tsx';
import { useReducedMotion } from '../hooks/useReducedMotion.ts';
import '../styles/landing.css';
import '../styles/legal.css';
import { useAppearance } from '../ui/Appearance.tsx';

export interface LegalSection {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly content: ReactNode;
}

interface LegalPageLayoutProps {
  readonly title: string;
  readonly eyebrow: string;
  readonly description: string;
  readonly intro: string;
  readonly canonicalPath: '/privacy-policy' | '/terms-and-conditions';
  readonly effectiveDate: string;
  readonly lastUpdated: string;
  readonly companionLink: {
    readonly to: '/privacy-policy' | '/terms-and-conditions';
    readonly label: string;
  };
  readonly sections: readonly LegalSection[];
}

function resolveCanonicalHref(canonicalPath: string): string {
  if (typeof window !== 'undefined' && window.location.origin) {
    const origin = window.location.origin;
    if (
      !origin.startsWith('http://localhost') &&
      !origin.startsWith('http://127.0.0.1')
    ) {
      return `${origin}${canonicalPath}`;
    }
  }
  return `https://eveniity.vercel.app${canonicalPath}`;
}

export function LegalPageLayout({
  title,
  eyebrow,
  description,
  intro,
  canonicalPath,
  effectiveDate,
  lastUpdated,
  companionLink,
  sections,
}: LegalPageLayoutProps) {
  const { light } = useAppearance();
  const { reducedMotion } = useReducedMotion();
  const mainRef = useRef<HTMLElement>(null);
  const [tocOpen, setTocOpen] = useState(false);
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? '');
  const [progress, setProgress] = useState(0);

  const sectionIds = useMemo(() => sections.map((s) => s.id), [sections]);

  useLayoutEffect(() => {
    const previousTitle = document.title;
    document.title = `${title} — Evenity`;

    let metaDesc = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    );
    const createdMeta = !metaDesc;
    const previousDesc = metaDesc?.getAttribute('content') ?? null;
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.name = 'description';
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', description);

    let canonical = document.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    const createdCanonical = !canonical;
    const previousCanonical = canonical?.getAttribute('href') ?? null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', resolveCanonicalHref(canonicalPath));

    return () => {
      document.title = previousTitle;
      if (createdMeta) {
        metaDesc?.remove();
      } else if (previousDesc !== null) {
        metaDesc?.setAttribute('content', previousDesc);
      }
      if (createdCanonical) {
        canonical?.remove();
      } else if (previousCanonical !== null) {
        canonical?.setAttribute('href', previousCanonical);
      }
    };
  }, [title, description, canonicalPath]);

  useEffect(() => {
    const updateScrollState = () => {
      const scrollableHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (scrollableHeight > 0) {
        const ratio = Math.min(
          100,
          Math.max(0, (window.scrollY / scrollableHeight) * 100),
        );
        setProgress(ratio);
      } else {
        setProgress(0);
      }

      let current = sectionIds[0] ?? '';
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= 130) {
          current = id;
        }
      }
      if (current) setActiveId(current);
    };

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    return () => window.removeEventListener('scroll', updateScrollState);
  }, [sectionIds]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )[0];
        if (visible?.target.id) {
          setActiveId(visible.target.id);
        }
      },
      { rootMargin: '-96px 0px -60% 0px', threshold: [0, 0.25] },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [sectionIds]);

  const handleTocNavigate = (
    event: React.MouseEvent<HTMLAnchorElement>,
    id: string,
  ) => {
    event.preventDefault();
    setTocOpen(false);
    setActiveId(id);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
      if (window.history?.replaceState) {
        window.history.replaceState(null, '', `#${id}`);
      }
    }
  };

  return (
    <div
      className="ev-landing-root"
      data-landing-theme={light ? 'light' : 'dark'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
    >
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <LandingNavigation reducedMotion={reducedMotion} mode="legal" />

      <div
        className="ev-legal-progress-track"
        role="progressbar"
        aria-label="Reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
      >
        <div
          className="ev-legal-progress-bar"
          style={{ transform: `scaleX(${(progress / 100).toFixed(4)})` }}
        />
      </div>

      <main
        className="landing-main ev-legal-main"
        id="main"
        tabIndex={-1}
        ref={mainRef}
      >
        <header className="ev-legal-hero">
          <div className="ev-legal-hero-inner">
            <Link to="/" className="ev-legal-back">
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back to Home</span>
            </Link>
            <p className="ev-legal-eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            <p className="ev-legal-intro">{intro}</p>
            <div className="ev-legal-meta">
              <span>
                <strong>Effective Date:</strong> {effectiveDate}
              </span>
              <span>
                <strong>Last Updated:</strong> {lastUpdated}
              </span>
              <span className="ev-legal-pill-badge">
                Demonstration &amp; Portfolio Platform
              </span>
              <Link className="ev-legal-switch-link" to={companionLink.to}>
                {companionLink.label}
              </Link>
            </div>
          </div>
        </header>

        <div className="ev-legal-grid">
          <aside className="ev-legal-toc-panel">
            <p className="ev-legal-toc-heading">Table of contents</p>
            <button
              type="button"
              className="ev-legal-toc-toggle"
              aria-expanded={tocOpen}
              aria-controls="ev-legal-toc-nav"
              onClick={() => setTocOpen((open) => !open)}
            >
              <span>Table of contents</span>
              <ChevronDown size={17} aria-hidden="true" />
            </button>
            <nav
              id="ev-legal-toc-nav"
              className="ev-legal-toc-nav"
              data-open={tocOpen ? 'true' : 'false'}
              aria-label="Table of contents"
            >
              <ul>
                {sections.map((section) => {
                  const isActive = activeId === section.id;
                  return (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        aria-current={isActive ? 'true' : undefined}
                        onClick={(e) => handleTocNavigate(e, section.id)}
                      >
                        <span className="ev-legal-toc-num">
                          {section.number}
                        </span>
                        <span>{section.title}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </aside>

          <article className="ev-legal-article">
            {sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="ev-legal-section"
                aria-labelledby={`heading-${section.id}`}
              >
                <h2 id={`heading-${section.id}`}>
                  <span className="ev-legal-num">{section.number}</span>
                  <span>{section.title}</span>
                </h2>
                {section.content}
              </section>
            ))}
          </article>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
