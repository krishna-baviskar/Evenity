import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Music,
  Search,
  SlidersHorizontal,
  Ticket,
  Trophy,
  Theater,
} from 'lucide-react';
import { z } from 'zod';
import { Dialog } from '../ui/Dialog.tsx';
import { useAccountApi } from '../auth/session.tsx';
import { formatInr } from '../lib/money.ts';
import { discoveryEvents } from './queries.ts';
import {
  readFilters,
  searchFilters,
  type FilterValues,
} from './search-input.ts';
import { SearchForm } from './SearchForm.tsx';
import { useCityPreference } from './city-preference.ts';

export function filterGroups(values: FilterValues) {
  return [
    ...new Set(
      Object.keys(values)
        .filter(
          (k) => k !== 'city' && !(k === 'sort' && values.sort === 'upcoming'),
        )
        .map((k) =>
          k.endsWith('Date') ? 'date' : k.endsWith('Price') ? 'price' : k,
        ),
    ),
  ];
}
export function DiscoveryTools() {
  const api = useAccountApi();
  const location = useLocation();
  const navigate = useNavigate();
  const { city } = useCityPreference(api.accountId);
  const values = readFilters(
    new URLSearchParams(location.pathname === '/events' ? location.search : ''),
  );
  if (!values.city && city) values.city = city;
  const [panel, setPanel] = useState<'search' | 'filters' | null>(null);
  useEffect(() => {
    if (location.hash === '#event-search') setPanel('search');
  }, [location.key, location.hash]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        event.preventDefault();
        setPanel('search');
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  const facets = useQuery({
    ...discoveryEvents(api, values.city ? { city: values.city } : undefined),
    enabled: panel === 'filters',
  });
  const count = filterGroups(values).length;
  const parsed = searchFilters.safeParse(values);
  return (
    <>
      <button
        className="customer-tool"
        aria-label="Search events"
        title="Search events (Ctrl+K)"
        onClick={() => setPanel('search')}
      >
        <Search />
      </button>
      <button
        className="customer-tool filter-trigger"
        aria-label="Advanced filters"
        title="Advanced filters"
        onClick={() => setPanel('filters')}
      >
        <SlidersHorizontal />
        {count > 0 && <small>{count}</small>}
      </button>
      {panel === 'search' && (
        <SearchOverlay
          values={values}
          close={() => setPanel(null)}
          filters={() => setPanel('filters')}
        />
      )}
      {panel === 'filters' && (
        <Dialog
          title="Advanced filters"
          description=""
          busy={false}
          dismiss={() => setPanel(null)}
        >
          <div className="discovery-drawer">
            <button
              className="discovery-close"
              onClick={() => setPanel(null)}
              aria-label="Close filters"
            >
              ×
            </button>
            <SearchForm
              drawer
              events={facets.data?.events ?? []}
              values={values}
              urlErrors={
                parsed.success ? {} : z.flattenError(parsed.error).fieldErrors
              }
              apply={(next) => {
                const params = new URLSearchParams(next);
                if (values.city) params.set('city', values.city);
                navigate({ pathname: '/events', search: params.toString() });
                setPanel(null);
              }}
            />
          </div>
        </Dialog>
      )}
    </>
  );
}
function SearchOverlay({
  values,
  close,
  filters,
}: {
  values: FilterValues;
  close(): void;
  filters(): void;
}) {
  const api = useAccountApi();
  const historyKey = 'evenity.search.' + api.accountId;
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(
        localStorage.getItem(historyKey) ?? '[]',
      );
      return Array.isArray(stored)
        ? stored.filter((v): v is string => typeof v === 'string').slice(0, 6)
        : [];
    } catch {
      return [];
    }
  });
  function save(next: string[]) {
    setRecent(next);
    try {
      localStorage.setItem(historyKey, JSON.stringify(next));
    } catch {
      /* Session only. */
    }
  }
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  const [all, setAll] = useState(false);
  const normalized = text.trim().replace(/\s+/g, ' ');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(normalized), 240);
    return () => clearTimeout(timer);
  }, [normalized]);
  const scope = { ...values };
  if (all) delete scope.city;
  const parsed = searchFilters.safeParse(scope);
  const result = useQuery({
    ...discoveryEvents(api, {
      ...parsed.data,
      ...(term ? { q: term, limit: 30 } : {}),
    }),
    enabled: parsed.success && term === normalized,
  });
  const score = (s: string) => s.toLowerCase();
  const events = [...(result.data?.events ?? [])];
  const sales = (e: (typeof events)[number]) =>
    e.totalCapacity - e.seatsAvailable;
  const rank = (e: (typeof events)[number]) =>
    score(e.eventCode) === score(term)
      ? 0
      : score(e.name) === score(term)
        ? 1
        : score(e.name).startsWith(score(term))
          ? 2
          : score(e.name).includes(score(term))
            ? 3
            : 4;
  events.sort(
    (a, b) =>
      (term ? rank(a) - rank(b) : sales(b) - sales(a)) ||
      a.dateTime.localeCompare(b.dateTime) ||
      a.id.localeCompare(b.id),
  );
  const trending = !term && events.some((e) => sales(e) > 0);
  const rows = events.filter((e) => !trending || sales(e) > 0).slice(0, 8);
  const list = useRef<HTMLDivElement>(null);
  const pending = normalized !== term || result.isPending;
  return (
    <Dialog title="Search events" description="" busy={false} dismiss={close}>
      <div
        className="discovery-search"
        onKeyDown={(e) => {
          const links = Array.from(list.current?.querySelectorAll('a') ?? []);
          if (!links.length) return;
          const index = links.indexOf(
            document.activeElement as HTMLAnchorElement,
          );
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            links[
              (index + (e.key === 'ArrowDown' ? 1 : -1) + links.length) %
                links.length
            ]?.focus();
          }
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
            e.preventDefault();
            links[0]?.click();
          }
        }}
      >
        <button
          aria-label="Close search"
          className="discovery-close"
          onClick={close}
        >
          ×
        </button>
        <input
          data-initial-focus
          type="search"
          aria-label="Search experiences"
          placeholder="Search events, venues or performers"
          value={text}
          maxLength={150}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="discovery-scope">
          <span>{all ? 'All Cities' : values.city || 'All Cities'}</span>
          <button onClick={filters}>Advanced filters</button>
        </div>
        {!text && recent.length > 0 && (
          <section>
            <h3>Recent searches</h3>
            {recent.map((q) => (
              <span key={q}>
                <button onClick={() => setText(q)}>{q}</button>
                <button
                  aria-label={'Remove ' + q}
                  onClick={() => save(recent.filter((v) => v !== q))}
                >
                  ×
                </button>
              </span>
            ))}
            <button onClick={() => save([])}>Clear history</button>
          </section>
        )}
        <h3>
          {term
            ? 'Search results'
            : trending
              ? 'Trending Now'
              : 'Upcoming Experiences'}
        </h3>
        {!parsed.success ? (
          <p>Review your advanced filters.</p>
        ) : pending ? (
          <p role="status">Searching events…</p>
        ) : result.isError ? (
          <button onClick={() => void result.refetch()}>
            Search unavailable. Retry
          </button>
        ) : rows.length ? (
          <div className="discovery-results" ref={list}>
            {rows.map((event) => {
              const Icon =
                event.category === 'concert'
                  ? Music
                  : event.category === 'sports'
                    ? Trophy
                    : event.category === 'theatre'
                      ? Theater
                      : Ticket;
              return (
                <Link
                  to={'/book/' + event.id}
                  key={event.id}
                  onClick={() => {
                    if (term)
                      save(
                        [term, ...recent.filter((q) => q !== term)].slice(0, 6),
                      );
                    close();
                  }}
                >
                  <Icon />
                  <span>
                    <strong>{event.name}</strong>
                    <small>
                      {[event.category, event.venue, event.city]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <small>
                    {event.seatsAvailable
                      ? formatInr(event.ticketPriceMinor)
                      : 'Sold Out'}
                  </small>
                  <ArrowRight size={16} />
                </Link>
              );
            })}
          </div>
        ) : (
          <p>
            No experiences found. Try a different search term, city or filter.
          </p>
        )}
        {text && <button onClick={() => setText('')}>Clear search</button>}
        {values.city && !all && (
          <button onClick={() => setAll(true)}>Search across all cities</button>
        )}
      </div>
    </Dialog>
  );
}
