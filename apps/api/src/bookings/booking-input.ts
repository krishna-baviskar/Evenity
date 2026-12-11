import { z } from 'zod';

import { maxEventInteger } from '../events/event-input.ts';

export const bookingInput = z.strictObject({
  tickets: z.int().min(1).max(maxEventInteger),
});
