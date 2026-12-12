import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { z } from 'zod';

import { ApiError } from '../lib/http.ts';
import { ErrorMessage, Notice } from '../ui/feedback.tsx';
import { Button, Input, focusField } from '../ui/forms.tsx';
import { AuthEntrancePortal } from '../spatial/AuthEntrancePortal.tsx';
import { signedInDestination } from './navigation.tsx';
import { useAuth } from './session.tsx';

const loginForm = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter a valid email address.').max(254)),
  password: z
    .string()
    .min(1, 'Enter your password.')
    .max(128, 'Use at most 128 characters.'),
});

type Fields = Partial<Record<keyof z.input<typeof loginForm>, string[]>>;

function loginError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS')
      return 'Invalid email or password.';
    if (error.status === 429) {
      const wait = error.retryAfter
        ? 'in ' + error.retryAfter + ' seconds.'
        : 'shortly.';
      return 'Too many sign-in attempts. Try again ' + wait;
    }
  }
  return 'We could not sign you in. Please try again.';
}

export default function LoginPage() {
  const auth = useAuth();
  const { state } = useLocation();
  const attempt = useRef<AbortController | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [fields, setFields] = useState<Fields>({});
  const [error, setError] = useState('');
  useEffect(() => () => attempt.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (attempt.current) return;
    setError('');
    auth.reportValidation(true);
    const form = event.currentTarget;
    const result = loginForm.safeParse(Object.fromEntries(new FormData(form)));
    if (!result.success) {
      auth.reportValidation(false);
      setFields(z.flattenError(result.error).fieldErrors);
      setError('Check the highlighted fields.');
      focusField(form, result.error.issues[0]?.path[0]?.toString());
      return;
    }

    setFields({});
    const controller = new AbortController();
    attempt.current = controller;
    try {
      await auth.authenticate(result.data, controller.signal);
    } catch (cause) {
      setError(loginError(cause));
    } finally {
      attempt.current = null;
    }
  }

  if (auth.session)
    return (
      <Navigate
        replace
        to={signedInDestination(auth.session.user.role, state?.returnTo)}
      />
    );
  const pending = auth.state.stage === 'AUTHENTICATING';
  const destinationRole =
    typeof state?.returnTo === 'string' && state.returnTo.startsWith('/admin')
      ? 'ADMIN'
      : 'CUSTOMER';

  return (
    <div className="auth-stage-layout">
      <AuthEntrancePortal
        doorState={pending ? 'authenticating' : 'closed'}
        destinationRole={destinationRole}
        subtitle={
          destinationRole === 'ADMIN'
            ? 'Authenticate to unlock the Evenity command centre.'
            : 'Authenticate to step inside live 3D venues.'
        }
      />
      <section className="auth-panel" data-scene="sign-in">
        <h1>Sign in</h1>
        {state?.registered === true && (
          <Notice>Account created. Sign in to continue.</Notice>
        )}
        {auth.state.stage === 'SESSION_EXPIRED' && (
          <Notice>Your session expired. Sign in again to continue.</Notice>
        )}
        <form noValidate onSubmit={submit}>
          <Input
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            required
            error={fields.email?.[0]}
          />
          <Input
            id="login-password"
            label="Password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            error={fields.password?.[0]}
          />
          <Button
            className="button-text"
            aria-controls="login-password"
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? 'Hide password' : 'Show password'}
          </Button>
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <Button type="submit" disabled={pending}>
            {pending ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
        <p>
          New to Evenity?{' '}
          <Link to="/register" state={{ returnTo: state?.returnTo }}>
            Create an account
          </Link>
        </p>
      </section>
    </div>
  );
}
