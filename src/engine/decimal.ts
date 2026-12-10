import Decimal from 'decimal.js';

// Configure high precision for intermediate monetary calculations
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export function d(value: Decimal.Value | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  return new Decimal(value);
}

export function roundMoney(value: Decimal.Value, decimals = 2): Decimal {
  return d(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP);
}

export function toMoneyNumber(value: Decimal.Value, decimals = 2): number {
  return roundMoney(value, decimals).toNumber();
}

export function sumDecimals(values: Array<Decimal.Value | null | undefined>): Decimal {
  return values.reduce<Decimal>((acc, val) => acc.plus(d(val)), new Decimal(0));
}

export { Decimal };
