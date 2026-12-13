import { useEffect, useRef, useState } from 'react';

import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { ApiError } from '../lib/http.ts';
import { LOADING_MESSAGES } from '../lib/loading/index.ts';
import { useAppearance } from '../ui/Appearance.tsx';
import { createGoogleChallenge } from './api.ts';
import {
  generateClientNonce,
  loadGoogleIdentityScript,
  readGoogleWebClientId,
  type GoogleAccountsId,
  type GoogleCredentialResponse,
} from './google-gsi.ts';
import { useAuth } from './session.tsx';

function googleErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'ACCOUNT_LINKING_REQUIRED':
        return 'An Evenity account with this email already exists. Please log in with your email and password.';
      case 'ADMIN_GOOGLE_LINK_FORBIDDEN':
        return 'Administrator accounts must sign in using email and password.';
      case 'ACCOUNT_DISABLED':
        return 'This account has been disabled.';
      case 'INVALID_GOOGLE_CREDENTIAL':
        return 'Google sign-in could not be verified or timed out. Please try again.';
      case 'INVALID_ORIGIN':
        return 'Google sign-in cannot be initiated from this origin.';
      case 'GOOGLE_AUTH_NOT_CONFIGURED':
        return 'Continue with Google is currently unavailable on the server.';
      case 'RATE_LIMIT_EXCEEDED': {
        const wait = error.retryAfter
          ? `in ${error.retryAfter} seconds.`
          : 'shortly.';
        return `Too many sign-in attempts. Try again ${wait}`;
      }
    }
  }
  return 'We could not complete Continue with Google. Please try again.';
}

export function GoogleSignInButton({
  disabled = false,
  onError,
}: {
  disabled?: boolean | undefined;
  onError: (message: string) => void;
}) {
  const clientId = readGoogleWebClientId();
  const auth = useAuth();
  const appearance = useAppearance();
  const hostRef = useRef<HTMLDivElement>(null);
  const submittingRef = useRef<AbortController | null>(null);
  const disabledRef = useRef(disabled);
  const onErrorRef = useRef(onError);

  disabledRef.current = disabled;
  onErrorRef.current = onError;

  const [nonceGeneration, setNonceGeneration] = useState(0);
  const [gsiApi, setGsiApi] = useState<GoogleAccountsId | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [verifyingGoogle, setVerifyingGoogle] = useState(false);
  const authRef = useRef(auth);
  authRef.current = auth;

  useEffect(() => () => submittingRef.current?.abort(), []);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    loadGoogleIdentityScript()
      .then((api) => {
        if (!cancelled) {
          setUnavailable(false);
          setGsiApi(api);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGsiApi(null);
          setUnavailable(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clientId]);

  useEffect(() => {
    const container = hostRef.current;
    if (!clientId || !gsiApi || !container) return;

    const currentNonce = generateClientNonce();

    async function handleCredential(response: GoogleCredentialResponse) {
      if (disabledRef.current || submittingRef.current) return;
      const credential = response.credential?.trim();
      if (!credential) return;

      onErrorRef.current('');
      const controller = new AbortController();
      submittingRef.current = controller;
      setVerifyingGoogle(true);

      try {
        const challenge = await createGoogleChallenge(controller.signal).catch(
          (error: unknown) => {
            if (
              controller.signal.aborted ||
              !(error instanceof ApiError) ||
              (error.code !== 'NETWORK' &&
                ![502, 503, 504].includes(error.status ?? 0))
            )
              throw error;
            return createGoogleChallenge(controller.signal);
          },
        );
        await authRef.current.authenticateWithGoogle(
          {
            credential,
            challengeId: challenge.challengeId,
            expectedNonce: currentNonce,
          },
          controller.signal,
        );
      } catch (cause) {
        if (!controller.signal.aborted) {
          onErrorRef.current(googleErrorMessage(cause));
          setNonceGeneration((count) => count + 1);
        }
      } finally {
        submittingRef.current = null;
        setVerifyingGoogle(false);
      }
    }

    gsiApi.initialize({
      client_id: clientId,
      nonce: currentNonce,
      ux_mode: 'popup',
      auto_select: false,
      itp_support: true,
      callback: (response) => {
        void handleCredential(response);
      },
    });
  }, [clientId, gsiApi, nonceGeneration]);

  useEffect(() => {
    const container = hostRef.current;
    if (!clientId || !gsiApi || !container) return;
    container.innerHTML = '';
    const measuredWidth = container.clientWidth;
    const buttonWidth = measuredWidth > 0 ? Math.min(360, measuredWidth) : 360;
    gsiApi.renderButton(container, {
      type: 'standard',
      theme: appearance.light ? 'outline' : 'filled_black',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      logo_alignment: 'left',
      width: buttonWidth,
    });
  }, [clientId, gsiApi, appearance.light, nonceGeneration]);

  if (!clientId) return null;

  return (
    <div className="auth-oauth">
      <div className="auth-divider" aria-hidden="true">
        <span>or</span>
      </div>
      {unavailable ? (
        <p className="auth-oauth-fallback" role="status">
          Google Sign-In is unavailable right now. Continue using your email and
          password.
        </p>
      ) : (
        <>
          <div
            ref={hostRef}
            className="auth-oauth-button-host"
            aria-busy={gsiApi === null || verifyingGoogle}
          />
          {verifyingGoogle ? (
            <p className="auth-oauth-fallback" role="status" aria-live="polite">
              <BrandLoadingIndicator
                message={LOADING_MESSAGES.auth.google}
                light={appearance.light}
              />
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
