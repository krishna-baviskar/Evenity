import type {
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

export function register(
  input: RegistrationInput,
): Promise<RegistrationResponse> {
  return request('/auth/register', 201, registrationResponse, {
    method: 'POST',
    body: input,
  });
}
