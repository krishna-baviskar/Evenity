import { useId, type ComponentPropsWithoutRef } from 'react';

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

export function focusField(form: HTMLFormElement, field: string | undefined) {
  if (!field) return;
  const input = form.elements.namedItem(field);
  if (input instanceof HTMLElement) input.focus();
}
