import { z } from 'zod';

export const registrationSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(15).max(128),
});

export type RegistrationInput = z.infer<typeof registrationSchema>;
