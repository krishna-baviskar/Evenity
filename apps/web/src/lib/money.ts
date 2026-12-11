const groups = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export function formatInr(minor: bigint | number | string): string {
  const paise = BigInt(minor);
  return (
    '₹' +
    groups.format(paise / 100n) +
    '.' +
    String(paise % 100n).padStart(2, '0')
  );
}
