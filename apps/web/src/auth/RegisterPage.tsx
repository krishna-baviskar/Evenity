import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';

import { ApiError } from '../lib/http.ts';
import { ErrorMessage } from '../ui/feedback.tsx';
import { Button, Input, focusField } from '../ui/forms.tsx';
import { AuthEntrancePortal } from '../spatial/AuthEntrancePortal.tsx';
import { register } from './api.ts';

const registrationForm = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter your name.')
      .max(120, 'Use at most 120 characters.'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email('Enter a valid email address.').max(254)),
    password: z
      .string()
      .min(15, 'Use at least 15 characters.')
      .max(128, 'Use at most 128 characters.'),
    confirmation: z.string(),
  })
  .refine(({ password, confirmation }) => password === confirmation, {
    path: ['confirmation'],
    message: 'Passwords must match.',
  });

type FieldErrors = Partial<
  Record<keyof z.input<typeof registrationForm>, string[]>
>;

export default function RegisterPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [fields, setFields] = useState<FieldErrors>({});
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError('');
    const form = event.currentTarget;
    const result = registrationForm.safeParse(
      Object.fromEntries(new FormData(form)),
    );
    if (!result.success) {
      setFields(z.flattenError(result.error).fieldErrors);
      focusField(form, result.error.issues[0]?.path[0]?.toString());
      setError('Check the highlighted fields.');
      return;
    }

    setFields({});
    submitting.current = true;
    setPending(true);
    const { name, email, password } = result.data;
    try {
      await register({ name, email, password });
      navigate('/login', {
        replace: true,
        state: { registered: true, returnTo: location.state?.returnTo },
      });
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'EMAIL_CONFLICT') {
        setFields({ email: ['This email already has an account.'] });
        setError('This email already has an account. You can sign in instead.');
        focusField(form, 'email');
      } else if (cause instanceof ApiError && cause.status === 429) {
        setError('Too many registration attempts. Try again shortly.');
      } else {
        setError('We could not create your account. Please try again.');
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <div className="auth-stage-layout">
      <AuthEntrancePortal
        doorState={pending ? 'authenticating' : 'closed'}
        destinationRole="CUSTOMER"
        subtitle="Create your Evenity pass to unlock interactive 3D venue discovery."
      />
      <section className="auth-panel" data-scene="sign-up">
        <h1>Create your account</h1>
        <p>Keep your live event tickets together in your Evenity wallet.</p>
        <form onSubmit={submit} noValidate>
          <Input
            name="name"
            label="Name"
            autoComplete="name"
            required
            error={fields.name?.[0]}
          />
          <Input
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            error={fields.email?.[0]}
          />
          <Input
            name="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            required
            hint="Use at least 15 characters."
            error={fields.password?.[0]}
          />
          <Input
            name="confirmation"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            required
            error={fields.confirmation?.[0]}
          />
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <Button type="submit" disabled={pending}>
            {pending ? 'Creating account…' : 'Create account'}
          </Button>
        </form>
        <p>
          Already have an account?{' '}
          <Link to="/login" state={location.state}>
            Sign in
          </Link>
        </p>
      </section>
    </div>
  );
}
