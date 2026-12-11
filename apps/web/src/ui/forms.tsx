import { useId, type ComponentPropsWithoutRef } from 'react';

import { parseWholeNumber } from '../lib/numbers.ts';

interface InputProps extends ComponentPropsWithoutRef<'input'> {
  label: string;
  error?: string | undefined;
  hint?: string;
}

export function Input({ label, error, hint, id, ...props }: InputProps) {
  const generated = useId();
  const inputId = id ?? generated;
  const descriptions = [hint && inputId + '-hint', error && inputId + '-error']
    .filter(Boolean)
    .join(' ');

  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <input
        {...props}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={descriptions || undefined}
      />
      {hint && <small id={inputId + '-hint'}>{hint}</small>}
      {error && (
        <small className="field-error" id={inputId + '-error'}>
          {error}
        </small>
      )}
    </div>
  );
}

export function Button({
  className = '',
  type = 'button',
  ...props
}: ComponentPropsWithoutRef<'button'>) {
  return <button {...props} type={type} className={'button ' + className} />;
}

export function Select({
  label,
  id,
  ...props
}: ComponentPropsWithoutRef<'select'> & { label: string }) {
  const generated = useId();
  const selectId = id ?? generated;
  return (
    <div className="field">
      <label htmlFor={selectId}>{label}</label>
      <select {...props} id={selectId} />
    </div>
  );
}

export function focusField(form: HTMLFormElement, field: string | undefined) {
  if (!field) return;
  const input = form.elements.namedItem(field);
  if (input instanceof HTMLElement) input.focus();
}

export function QuantitySelector({
  label,
  value,
  max,
  error,
  onChange,
}: {
  label: string;
  value: string;
  max: number;
  error?: string | undefined;
  onChange(value: string): void;
}) {
  const selected = parseWholeNumber(value, 1, max);
  return (
    <div className="quantity-selector">
      <Input
        label={label}
        name="quantity"
        value={value}
        inputMode="numeric"
        required
        error={error}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      <Button
        className="button-secondary"
        aria-label={'Decrease ' + label.toLowerCase()}
        disabled={selected === undefined || selected <= 1}
        onClick={() => onChange(String((selected ?? 1) - 1))}
      >
        −
      </Button>
      <Button
        className="button-secondary"
        aria-label={'Increase ' + label.toLowerCase()}
        disabled={selected === undefined || selected >= max}
        onClick={() => onChange(String((selected ?? 0) + 1))}
      >
        +
      </Button>
    </div>
  );
}
