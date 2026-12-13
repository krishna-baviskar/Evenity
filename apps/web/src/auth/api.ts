import type {
  GoogleChallengeResponse,
  GoogleLoginInput,
  LoginInput,
  LoginResponse,
  RegistrationInput,
  RegistrationResponse,
} from '@evenity/contracts';
import { z } from 'zod';

import { request } from '../lib/http.ts';

export const publicUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  role: z.enum(['CUSTOMER', 'ADMIN']),
});

const registrationResponse = z.object({
  user: publicUserSchema.extend({ role: z.literal('CUSTOMER') }),
});

const loginResponse = z.object({
  token: z.string().min(1),
  user: publicUserSchema,
});

const googleChallengeResponse = z.object({
  challengeId: z.uuid(),
  nonce: z.string().min(16),
  expiresAt: z.string().min(1),
});

export function login(
  input: LoginInput,
  signal: AbortSignal,
): Promise<LoginResponse> {
  return request('/auth/login', 200, loginResponse, {
    method: 'POST',
    body: input,
    signal,
  });
}

export function createGoogleChallenge(
  signal?: AbortSignal,
): Promise<GoogleChallengeResponse> {
  return request('/auth/google/challenge', 201, googleChallengeResponse, {
    method: 'POST',
    signal,
  });
}

export function loginWithGoogle(
  input: GoogleLoginInput,
  signal: AbortSignal,
): Promise<LoginResponse> {
  return request('/auth/google', 200, loginResponse, {
    method: 'POST',
    body: input,
    signal,
  });
}

export function register(
  input: RegistrationInput,
): Promise<RegistrationResponse> {
  return request('/auth/register', 201, registrationResponse, {
    method: 'POST',
    body: input,
  });
}
