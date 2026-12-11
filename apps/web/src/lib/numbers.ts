export const maxEventInteger = 2_147_483_647;

export function parseWholeNumber(
  value: string,
  min: number,
  max = maxEventInteger,
) {
  if (!/^\d+$/.test(value)) return undefined;
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= min && amount <= max
    ? amount
    : undefined;
}
