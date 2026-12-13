import {
  canonicalCity,
  cityAliases as aliases,
} from '@evenity/contracts/cities';
import { ChevronDown, MapPin } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useOptionalAccountApi } from '../auth/session.tsx';
import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { discoveryEvents } from './queries.ts';
import { useCityPreference } from './city-preference.ts';
import './discovery-tools.css';

const popular = [
  [
    'Mumbai',
    18.94,
    72.84,
    'M8 46V24h8v-6h5v6h5v-4h12v4h5v-6h5v6h8v22H39v-9q-7-14-14 0v9z',
  ],
  [
    'Delhi-NCR',
    28.61,
    77.21,
    'M12 46v-5h5V23h-2v-5h4v-5h26v5h4v5h-2v18h5v5H38V34q-6-10-12 0v12z',
  ],
  [
    'Bengaluru',
    12.97,
    77.59,
    'M5 46V32h10v-6h9v-6h3q0-9 5-11 5 2 5 11h3v6h9v6h10v14z M17 33h30 M22 36v8m7-8v8m7-8v8m7-8v8',
  ],
  [
    'Hyderabad',
    17.39,
    78.49,
    'M9 46V16l3-6 3 6v12h34V16l3-6 3 6v30H38v-7q-6-12-12 0v7z M18 27V14l2-4 2 4v13m20 0V14l2-4 2 4v13',
  ],
  [
    'Chandigarh',
    30.73,
    76.78,
    'M29 45V32L14 21l-4-8 12 7-7-13 13 11-4-15 10 13 2-12 5 14 9-7-3 12-11 9v13z',
  ],
  [
    'Ahmedabad',
    23.02,
    72.57,
    'M5 46V23q27-17 54 0v23z M12 44V31q8-14 16 0v13m7 0V31q8-14 16 0v13 M20 42V29m0 8-5-5m5 2 4-5m19 13V29m0 8-5-5m5 2 4-5',
  ],
  [
    'Pune',
    18.52,
    73.86,
    'M5 46V27h4v-5h4v5h5v-5h5v5h4V17l5-5 5 5v10h4v-5h5v5h5v-5h4v5h4v19H38V35q-6-9-12 0v11z',
  ],
  [
    'Chennai',
    13.08,
    80.27,
    'M8 46v-6h4v-6h4v-6h4v-6h4v-6h4v-6h8v6h4v6h4v6h4v6h4v6h4v6H37v-8H27v8z M17 33h30m-26-6h22m-18-6h14',
  ],
  [
    'Kolkata',
    22.57,
    88.36,
    'M6 46V31l6-6 6 6v4h5V23h2q0-10 7-13 7 3 7 13h2v12h5v-4l6-6 6 6v15z M22 29h20m-15 8v7m5-7v7m5-7v7',
  ],
  [
    'Kochi',
    9.93,
    76.27,
    'M5 44h54M18 43l8-33 7 33M7 19l47 9-28-18 M10 20q7 20 23 16l21-8 M17 22l6 12m2-10 6 11m2-10 5 8',
  ],
] as const;
export function CityChooser() {
  const api = useOptionalAccountApi();
  const { city, choose } = useCityPreference(api?.accountId ?? 'guest');
  const [params, setParams] = useSearchParams();
  const eventsRoute = useLocation().pathname === '/events';
  const current = (eventsRoute && params.get('city')) || city;
  const label = current === null ? 'Select City' : current || 'All Cities';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [detect, setDetect] = useState('');
  const [found, setFound] = useState('');
  const catalogue = useQuery({ ...discoveryEvents(api), enabled: open });
  const names = [
    ...new Set([
      ...popular.map((row) => row[0]),
      'Gurugram',
      ...(catalogue.data?.events.flatMap((e) =>
        e.city ? [canonicalCity(e.city)] : [],
      ) ?? []),
    ]),
  ].sort();
  const term = query.trim().toLowerCase();
  const matches = names.filter(
    (name) =>
      name.toLowerCase().includes(term) ||
      Object.entries(aliases).some(
        ([alias, canonical]) =>
          canonical === name && alias.toLowerCase().includes(term),
      ),
  );
  function select(name: string) {
    choose(name);
    if (eventsRoute) {
      const next = new URLSearchParams(params);
      if (name) next.set('city', name);
      else next.delete('city');
      setParams(next);
    }
    setOpen(false);
  }
  function locate() {
    if (!navigator.geolocation) {
      setDetect('Location is unavailable. Select your city manually.');
      return;
    }
    setDetect('Detecting your location...');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const distances = popular
          .map(([name, lat, lon]) => ({
            name,
            km:
              111 *
              Math.hypot(
                coords.latitude - lat,
                (coords.longitude - lon) * Math.cos((lat * Math.PI) / 180),
              ),
          }))
          .sort((a, b) => a.km - b.km);
        const closest = distances[0];
        if (closest && closest.km + coords.accuracy / 1000 < 45) {
          setFound(closest.name);
          setDetect('We found ' + closest.name + '.');
        } else
          setDetect(
            'Choose your city manually. No supported city was close enough.',
          );
      },
      (error) =>
        setDetect(
          (error.code === 1
            ? 'Location access was denied.'
            : error.code === 3
              ? 'Location request timed out.'
              : 'Location is unavailable.') + ' Select your city manually.',
        ),
      { timeout: 10000 },
    );
  }
  return (
    <>
      <button
        className="customer-tool city-trigger"
        aria-label={label}
        title={label}
        onClick={() => {
          setOpen(true);
          setQuery('');
          setExpanded(false);
          setDetect('');
          setFound('');
        }}
      >
        <MapPin />
        <span>{label}</span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <Dialog
          title="Select city"
          description=""
          busy={false}
          dismiss={() => setOpen(false)}
        >
          <div className="city-directory">
            <button
              className="discovery-close"
              aria-label="Close city selector"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
            <input
              type="search"
              data-initial-focus
              aria-label="Search for your city"
              placeholder="Search for your city"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              disabled={detect === 'Detecting your location...'}
              onClick={locate}
            >
              Detect my location
            </button>
            <span role="status">
              {detect === 'Detecting your location...' ? (
                <BrandLoadingIndicator message={detect} />
              ) : (
                detect
              )}
            </span>
            {found && (
              <>
                <button onClick={() => select(found)}>Use {found}</button>
                <button
                  onClick={() => {
                    setFound('');
                    setDetect('');
                  }}
                >
                  Choose another city
                </button>
              </>
            )}
            {!term && (
              <>
                <h3>Popular Cities</h3>
                <div className="city-popular">
                  {popular.map(([name, , , path]) => (
                    <button
                      key={name}
                      aria-pressed={name === current}
                      onClick={() => select(name)}
                    >
                      <svg aria-hidden="true" viewBox="0 0 64 54">
                        <path d={path + ' M4 48h56'} />
                      </svg>
                      {name}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setExpanded(!expanded)}
                  aria-expanded={expanded}
                >
                  {expanded ? 'Show Less' : 'View All Cities'}
                </button>
              </>
            )}
            {(expanded || term) && (
              <>
                <h3>{term ? 'Matching cities' : 'Other Cities'}</h3>
                <div className="city-list">
                  {matches
                    .filter(
                      (name) => term || !popular.some(([p]) => p === name),
                    )
                    .map((name) => (
                      <button
                        aria-pressed={name === current}
                        key={name}
                        onClick={() => select(name)}
                      >
                        {name}
                      </button>
                    ))}
                </div>
              </>
            )}
            {term && !matches.length && (
              <p>
                We couldn't find that city.{' '}
                <button onClick={() => setQuery('')}>Clear search</button>
              </p>
            )}
            <button onClick={() => select('')}>Browse All Cities</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
