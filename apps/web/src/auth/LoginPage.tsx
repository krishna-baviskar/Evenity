import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { z } from 'zod';

import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { ApiError } from '../lib/http.ts';
import { ErrorMessage, Notice } from '../ui/feedback.tsx';
import { Button, Input, focusField } from '../ui/forms.tsx';
import { useOutletContext } from 'react-router-dom';
import type { AuthDraft } from './AuthLayout.tsx';
import { GoogleSignInButton } from './GoogleSignInButton.tsx';
import { resolveReturnTo, signedInDestination } from './navigation.tsx';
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
  const { state, search } = useLocation();
  const returnTo = resolveReturnTo(state, search);
  const attempt = useRef<AbortController | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const draft = useOutletContext<AuthDraft>();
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
        to={signedInDestination(auth.session.user.role, returnTo)}
      />
    );
  const pending = auth.state.stage === 'AUTHENTICATING';
  return (
    <section className="auth-fields" data-scene="sign-in">
      <h1>Welcome back.</h1>
      <p>Please enter your credentials.</p>
      {state?.registered === true && (
        <Notice>Account created. Sign in to continue.</Notice>
      )}
      {auth.state.stage === 'SESSION_EXPIRED' && (
        <Notice>Your session expired. Sign in again to continue.</Notice>
      )}
      <form noValidate onSubmit={submit}>
        <Input
          label="Your email address"
          name="email"
          defaultValue={draft.email.current}
          onChange={(event) => {
            draft.email.current = event.target.value;
          }}
          placeholder="Enter your email"
          type="email"
          autoComplete="username"
          required
          error={fields.email?.[0]}
        />
        <div className="auth-password">
          <Input
            placeholder="Enter your password"
            id="login-password"
            label="Your password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            error={fields.password?.[0]}
          />
          <Button
            className="auth-eye"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-controls="login-password"
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </Button>
        </div>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button type="submit" disabled={pending}>
          {pending ? (
            <span data-testid="auth-submit-indicator">
              <BrandLoadingIndicator message="Signing in… Verifying your credentials" />
            </span>
          ) : (
            'Log in'
          )}
        </Button>
      </form>
      <GoogleSignInButton disabled={pending} onError={setError} />
      <p className="auth-legal-note">
        <Link to="/privacy-policy">Privacy Policy</Link> &middot;{' '}
        <Link to="/terms-and-conditions">Terms &amp; Conditions</Link>
      </p>
      <p>
        New to Evenity?{' '}
        <Link to="/register" state={{ returnTo }}>
          Sign up
        </Link>
      </p>
    </section>
  );
}
