import { z } from 'zod';

import { seatCountSchema } from '../events/event-input.ts';

export const bookingInput = z.strictObject({
  tickets: seatCountSchema,
});
