import { expect, test } from 'vitest';

import { formatInr, parseRupees } from '../src/lib/money.ts';

test('formats the maximum persisted product and zero as exact paise', () => {
  expect(formatInr('4611686014132420609')).toBe(
    '₹46,11,68,60,14,13,24,206.09',
  );
  expect(formatInr('0')).toBe('₹0.00');
  expect(parseRupees('21474836.47')).toBe(2_147_483_647);
  expect(parseRupees('21474836.48')).toBeUndefined();
  expect(parseRupees('1.001')).toBeUndefined();
});
