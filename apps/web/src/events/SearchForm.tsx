import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';

import { timeZone } from '../lib/time.tsx';
import { ErrorMessage } from '../ui/feedback.tsx';
import { Button, Input, focusField } from '../ui/forms.tsx';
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
}: {
  values: FilterValues;
  urlErrors: FilterErrors;
  apply(values: FilterValues): void;
}) {
  const signature = new URLSearchParams(values).toString();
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
      <div key={signature} className="filter-grid">
        <Input
          name="name"
          label="Event name"
          type="search"
          placeholder="Search by name"
          defaultValue={values.name}
          error={errors.name?.[0]}
        />
        <Input
          name="venue"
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
          <option value="concert" />
          <option value="sports" />
          <option value="conference" />
          <option value="theatre" />
        </datalist>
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
      {Object.keys(errors).length > 0 && (
        <ErrorMessage>Check the highlighted search filters.</ErrorMessage>
      )}
      <div className="actions">
        <Button type="submit">
          <Search size={17} aria-hidden="true" /> Search events
        </Button>
        <Button
          className="button-secondary"
          onClick={(event) => {
            event.currentTarget.form?.reset();
            setDraftError(undefined);
            apply({});
          }}
        >
          Clear filters
        </Button>
      </div>
    </form>
  );
}
