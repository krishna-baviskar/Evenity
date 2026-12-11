import { maxEventInteger } from './numbers.ts';

const groups = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export function parseRupees(value: string) {
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!parts?.[1]) return undefined;
  const whole = parts[1].replace(/^0+(?=\d)/, '');
  if (whole.length > 8) return undefined;
  const minor = BigInt(whole + (parts[2] ?? '').padEnd(2, '0'));
  return minor <= maxEventInteger ? Number(minor) : undefined;
}

export function multiplyPaise(unitPriceMinor: number, quantity: number) {
  return BigInt(unitPriceMinor) * BigInt(quantity);
}

export function asRupeeInput(minor: number) {
  return (
    String(Math.floor(minor / 100)) + '.' + String(minor % 100).padStart(2, '0')
  );
}

export function formatInr(minor: bigint | number | string): string {
  const paise = BigInt(minor);
  return (
    '₹' +
    groups.format(paise / 100n) +
    '.' +
    String(paise % 100n).padStart(2, '0')
  );
}
