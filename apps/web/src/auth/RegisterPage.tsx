import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';

import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { ApiError } from '../lib/http.ts';
import { ErrorMessage } from '../ui/feedback.tsx';
import { Button, Input, focusField } from '../ui/forms.tsx';
import { useOutletContext } from 'react-router-dom';
import type { AuthDraft } from './AuthLayout.tsx';
import { GoogleSignInButton } from './GoogleSignInButton.tsx';
import { resolveReturnTo, signedInDestination } from './navigation.tsx';
import { register } from './api.ts';
import { useAuth } from './session.tsx';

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
  const auth = useAuth();
  const location = useLocation();
  const returnTo = resolveReturnTo(location.state, location.search);
  const navigate = useNavigate();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const draft = useOutletContext<AuthDraft>();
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
        state: { registered: true, returnTo },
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

  if (auth.session)
    return (
      <Navigate
        replace
        to={signedInDestination(auth.session.user.role, returnTo)}
      />
    );

  return (
    <section className="auth-fields" data-scene="sign-up">
      <h1>Create your account.</h1>
      <p>Your next unforgettable experience starts here.</p>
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
          defaultValue={draft.email.current}
          onChange={(event) => {
            draft.email.current = event.target.value;
          }}
          placeholder="Enter your email"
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
          {pending ? (
            <span data-testid="auth-submit-indicator">
              <BrandLoadingIndicator message="Creating account…" />
            </span>
          ) : (
            'Create account'
          )}
        </Button>
      </form>
      <GoogleSignInButton
        disabled={pending || auth.state.stage === 'AUTHENTICATING'}
        onError={setError}
      />
      <p className="auth-legal-note">
        By creating an account, you agree to the{' '}
        <Link to="/terms-and-conditions">Terms &amp; Conditions</Link> and
        acknowledge the <Link to="/privacy-policy">Privacy Policy</Link>.
      </p>
      <p>
        Already have an account?{' '}
        <Link to="/login" state={{ returnTo }}>
          Log in
        </Link>
      </p>
    </section>
  );
}
