import type {
  GoogleLoginInput,
  LoginInput,
  LoginResponse,
} from '@evenity/contracts';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { ApiError } from '../lib/http.ts';
import { login, loginWithGoogle } from './api.ts';

type Session = LoginResponse;

export type AuthState =
  | {
      stage:
        | 'IDLE'
        | 'VALIDATING'
        | 'AUTHENTICATING'
        | 'VALIDATION_FAILED'
        | 'AUTHENTICATION_FAILED'
        | 'SESSION_EXPIRED';
    }
  | {
      stage: 'AUTHENTICATED_CUSTOMER' | 'AUTHENTICATED_ADMIN';
      session: Session;
    };

type LoginEvent =
  | {
      type:
        | 'VALIDATION_STARTED'
        | 'VALIDATION_REJECTED'
        | 'REQUEST_STARTED'
        | 'REQUEST_REJECTED'
        | 'EXPIRED'
        | 'RESET';
    }
  | { type: 'REQUEST_ACCEPTED'; session: Session };

function transition(event: LoginEvent): AuthState {
  switch (event.type) {
    case 'VALIDATION_STARTED':
      return { stage: 'VALIDATING' };
    case 'VALIDATION_REJECTED':
      return { stage: 'VALIDATION_FAILED' };
    case 'REQUEST_STARTED':
      return { stage: 'AUTHENTICATING' };
    case 'REQUEST_REJECTED':
      return { stage: 'AUTHENTICATION_FAILED' };
    case 'EXPIRED':
      return { stage: 'SESSION_EXPIRED' };
    case 'RESET':
      return { stage: 'IDLE' };
    case 'REQUEST_ACCEPTED':
      return {
        stage:
          event.session.user.role === 'ADMIN'
            ? 'AUTHENTICATED_ADMIN'
            : 'AUTHENTICATED_CUSTOMER',
        session: event.session,
      };
  }
}

interface Auth {
  state: AuthState;
  session: Session | null;
  reportValidation(validating: boolean): void;
  authenticate(input: LoginInput, signal: AbortSignal): Promise<void>;
  authenticateWithGoogle(
    input: GoogleLoginInput,
    signal: AbortSignal,
  ): Promise<void>;
  signOut(): void;
  isCurrent(session: Session): boolean;
  authorize<T>(
    session: Session,
    work: (token: string) => Promise<T>,
  ): Promise<T>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const current = useRef<Session | null>(null);
  const [state, setState] = useState<AuthState>({ stage: 'IDLE' });

  function endSession(type: 'RESET' | 'EXPIRED') {
    current.current = null;
    queryClient.clear();
    setState(transition({ type }));
  }

  async function runAuthRequest(
    work: (requestSignal: AbortSignal) => Promise<Session>,
    signal: AbortSignal,
  ) {
    setState(transition({ type: 'REQUEST_STARTED' }));
    const reset = () => setState(transition({ type: 'RESET' }));
    signal.addEventListener('abort', reset, { once: true });
    try {
      const session = await work(signal);
      if (signal.aborted) return;
      queryClient.clear();
      current.current = session;
      setState(transition({ type: 'REQUEST_ACCEPTED', session }));
    } catch (error) {
      if (signal.aborted) return;
      setState(transition({ type: 'REQUEST_REJECTED' }));
      throw error;
    } finally {
      signal.removeEventListener('abort', reset);
    }
  }

  function authenticate(input: LoginInput, signal: AbortSignal) {
    return runAuthRequest((s) => login(input, s), signal);
  }

  function authenticateWithGoogle(
    input: GoogleLoginInput,
    signal: AbortSignal,
  ) {
    return runAuthRequest((s) => loginWithGoogle(input, s), signal);
  }

  async function authorize<T>(
    session: Session,
    work: (token: string) => Promise<T>,
  ) {
    try {
      return await work(session.token);
    } catch (error) {
      if (
        current.current === session &&
        error instanceof ApiError &&
        error.status === 401
      ) {
        endSession('EXPIRED');
      }
      throw error;
    }
  }

  const value: Auth = {
    state,
    session: 'session' in state ? state.session : null,
    reportValidation: (validating) =>
      setState(
        transition({
          type: validating ? 'VALIDATION_STARTED' : 'VALIDATION_REJECTED',
        }),
      ),
    authenticate,
    authenticateWithGoogle,
    signOut: () => endSession('RESET'),
    isCurrent: (session) => current.current === session,
    authorize,
  };
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('Evenity authentication requires its provider.');
  return auth;
}

export interface AccountApi {
  accountId: string;
  isCurrent(): boolean;
  call<T>(work: (token: string) => Promise<T>): Promise<T>;
}

export function useOptionalAccountApi(): AccountApi | null {
  const { session, authorize, isCurrent } = useAuth();
  const handlers = useRef({ authorize, isCurrent });
  handlers.current = { authorize, isCurrent };
  return useMemo<AccountApi | null>(
    () =>
      session
        ? {
            accountId: session.user.id,
            isCurrent: () => handlers.current.isCurrent(session),
            call: (work) => handlers.current.authorize(session, work),
          }
        : null,
    [session],
  );
}

export function useAccountApi(): AccountApi {
  const api = useOptionalAccountApi();
  if (!api) throw new Error('This operation requires an Evenity session.');
  return api;
}
