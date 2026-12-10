import { z } from 'zod';

export const identitySchema = z.object({
  id: z.uuid(),
  role: z.enum(['CUSTOMER', 'ADMIN']),
});

export type AuthenticatedIdentity = z.infer<typeof identitySchema>;
