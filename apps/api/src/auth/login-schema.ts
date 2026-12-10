import { z } from 'zod';

import { normalizedEmail, passwordInput } from './registration-schema.ts';

export const loginSchema = z.strictObject({
  email: normalizedEmail,
  password: passwordInput.min(1),
});

export type LoginInput = z.infer<typeof loginSchema>;
