import { z } from 'zod';

export const normalizedEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));
export const passwordInput = z.string().max(128);

export const registrationSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  email: normalizedEmail,
  password: passwordInput.min(15),
});

export type RegistrationInput = z.infer<typeof registrationSchema>;
