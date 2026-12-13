import type { EventDetails } from '@evenity/contracts';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { z } from 'zod';

import { timeZone, toLocalInput } from '../lib/time.tsx';
import { ErrorMessage } from '../ui/feedback.tsx';
import { Button, Input, Select, focusField } from '../ui/forms.tsx';
import {
  readFilters,
  searchFilters,
  type FilterErrors,
  type FilterValues,
} from './search-input.ts';

export function SearchForm({
  values,
  urlErrors,
  apply,
  drawer = false,
  events = [],
}: {
  drawer?: boolean;
  events?: EventDetails[];
  values: FilterValues;
  urlErrors: FilterErrors;
  apply(values: FilterValues): void;
}) {
  const signature = new URLSearchParams(values).toString();
  const { hash, key } = useLocation();
  useEffect(() => {
    if (hash === '#event-search')
      document.getElementById('event-search')?.focus();
  }, [hash, key]);
  const [advanced, setAdvanced] = useState(
    drawer ||
      Object.keys(values).some((key) => key !== 'name') ||
      Object.keys(urlErrors).length > 0,
  );
  const [draftError, setDraftError] = useState<{
    signature: string;
    fields: FilterErrors;
  }>();
  const errors =
    draftError?.signature === signature ? draftError.fields : urlErrors;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const filters = readFilters(new FormData(form));
    const parsed = searchFilters.safeParse(filters);
    if (!parsed.success) {
      setAdvanced(true);
      setDraftError({
        signature,
        fields: z.flattenError(parsed.error).fieldErrors,
      });
      focusField(form, parsed.error.issues[0]?.path[0]?.toString());
      return;
    }
    setDraftError(undefined);
    apply(filters);
  }

  return (
    <form
      className="search-panel"
      aria-label="Event filters"
      onSubmit={submit}
      noValidate
    >
      <div key={signature}>
        <div className="programme-search">
          <Input
            id="event-search"
            name="name"
            label="Event name"
            type="search"
            placeholder="Search events by name"
            defaultValue={values.name}
            error={errors.name?.[0]}
          />
          {!drawer && (
            <Button
              type="submit"
              aria-label="Search events"
              title="Search events"
            >
              <Search size={18} />
            </Button>
          )}
          {!drawer && (
            <Button
              className="button-secondary"
              aria-expanded={advanced}
              aria-label="More filters"
              title="More filters"
              onClick={() => setAdvanced(!advanced)}
            >
              <SlidersHorizontal size={18} />
            </Button>
          )}
        </div>
        <div className="advanced-filters filter-grid" hidden={!advanced}>
          <Select
            name="availability"
            label="Availability"
            defaultValue={values.availability ?? ''}
          >
            <option value="">Any availability</option>
            <option value="available">Tickets available</option>
            <option value="sold-out">Sold out</option>
          </Select>
          <Select
            name="bookingMode"
            label="Booking mode"
            defaultValue={values.bookingMode ?? ''}
          >
            <option value="">All booking modes</option>
            <option value="GENERAL_ADMISSION">General admission</option>
            <option value="ASSIGNED_SEATING">Assigned seating</option>
          </Select>
          <Select name="sort" label="Sort by" defaultValue={values.sort ?? ''}>
            <option value="">Upcoming first</option>
            <option value="recent">Recently added</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </Select>
          {!drawer && (
            <Input
              name="city"
              label="City"
              defaultValue={values.city}
              error={errors.city?.[0]}
              maxLength={100}
            />
          )}
          <Input
            name="language"
            list={'filter-language'}
            label="Language"
            defaultValue={values.language}
            error={errors.language?.[0]}
            maxLength={100}
          />
          <Input
            name="genre"
            list={'filter-genre'}
            label="Genre"
            defaultValue={values.genre}
            error={errors.genre?.[0]}
            maxLength={100}
          />
          <Input
            name="performer"
            list={'filter-performer'}
            label="Performer"
            defaultValue={values.performer}
            error={errors.performer?.[0]}
            maxLength={100}
          />
          <Input
            name="eventCode"
            label="Event code"
            defaultValue={values.eventCode}
            error={errors.eventCode?.[0]}
            maxLength={64}
          />
          <Input
            name="venue"
            list={'filter-venue'}
            label="Venue"
            placeholder="City or venue"
            defaultValue={values.venue}
            error={errors.venue?.[0]}
          />
          <Input
            name="category"
            label="Category"
            placeholder="Concert, sports…"
            list="search-categories"
            defaultValue={values.category}
            error={errors.category?.[0]}
          />
          <datalist id="search-categories">
            {(drawer
              ? [...new Set(events.map((e) => e.category))]
              : ['concert', 'sports', 'conference', 'theatre']
            ).map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {(['language', 'genre', 'performer', 'venue'] as const).map(
            (field) => (
              <datalist key={field} id={'filter-' + field}>
                {[
                  ...new Set(
                    events.flatMap((e) => (e[field] ? [e[field]] : [])),
                  ),
                ]
                  .sort()
                  .map((name) => (
                    <option key={name} value={name} />
                  ))}
              </datalist>
            ),
          )}
          {drawer && (
            <fieldset className="date-presets">
              <legend>When</legend>
              {['Today', 'Tomorrow', 'This weekend', 'Next 7 days'].map(
                (label) => (
                  <Button
                    key={label}
                    className="button-secondary"
                    onClick={(event) => {
                      const form = event.currentTarget.form;
                      if (!form) return;
                      const start = new Date();
                      const day = start.getDay();
                      const offset =
                        label === 'Tomorrow'
                          ? 1
                          : label === 'This weekend' && day !== 0
                            ? 6 - day
                            : 0;
                      start.setDate(start.getDate() + offset);
                      const end = new Date(start);
                      end.setDate(
                        start.getDate() +
                          (label === 'Next 7 days'
                            ? 7
                            : label === 'This weekend' && start.getDay() === 6
                              ? 2
                              : 1),
                      );
                      (
                        form.elements.namedItem('startDate') as HTMLInputElement
                      ).value = toLocalInput(start.toISOString()).slice(0, 10);
                      (
                        form.elements.namedItem('endDate') as HTMLInputElement
                      ).value = toLocalInput(end.toISOString()).slice(0, 10);
                    }}
                  >
                    {label}
                  </Button>
                ),
              )}
            </fieldset>
          )}
          <Input
            name="startDate"
            label="From date"
            type="date"
            defaultValue={values.startDate}
            hint={'Inclusive · ' + timeZone}
            error={errors.startDate?.[0]}
          />
          <Input
            name="endDate"
            label="Before date"
            type="date"
            defaultValue={values.endDate}
            hint={'Exclusive · ' + timeZone}
            error={errors.endDate?.[0]}
          />
          <Input
            name="minPrice"
            label="Minimum price (₹)"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={values.minPrice}
            error={errors.minPrice?.[0]}
          />
          <Input
            name="maxPrice"
            label="Maximum price (₹)"
            inputMode="decimal"
            placeholder="Any price"
            defaultValue={values.maxPrice}
            error={errors.maxPrice?.[0]}
          />
        </div>
      </div>
      {Object.keys(errors).length > 0 && (
        <ErrorMessage>Check the highlighted search filters.</ErrorMessage>
      )}
      {(advanced || signature) && (
        <div className="actions">
          {drawer && <Button type="submit">Apply filters</Button>}
          <Button
            className="button-secondary"
            onClick={(event) => {
              event.currentTarget.form?.reset();
              setDraftError(undefined);
              if (drawer && event.currentTarget.form) {
                for (const field of event.currentTarget.form.elements)
                  if (
                    field instanceof HTMLInputElement ||
                    field instanceof HTMLSelectElement
                  )
                    field.value = '';
              } else apply({});
            }}
          >
            Clear filters
          </Button>
        </div>
      )}
    </form>
  );
}
