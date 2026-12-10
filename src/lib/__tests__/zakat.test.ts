import { describe, expect, it } from 'vitest';
import {
  calculateZakat,
  nisabAmount,
  parseAmount,
  NISAB_GOLD_GRAMS,
  NISAB_SILVER_GRAMS,
  type ZakatInputs,
} from '@/lib/zakat';

function inputs(overrides: Partial<ZakatInputs> = {}): ZakatInputs {
  return {
    cash: 0,
    bank: 0,
    goldValue: 0,
    silverValue: 0,
    investments: 0,
    business: 0,
    receivables: 0,
    liabilities: 0,
    goldPricePerGram: 80,
    silverPricePerGram: 1,
    ...overrides,
  };
}

describe('nisabAmount', () => {
  it('uses the gold and silver gram thresholds', () => {
    expect(nisabAmount('gold', 80, 1)).toBe(NISAB_GOLD_GRAMS * 80);
    expect(nisabAmount('silver', 80, 1)).toBe(NISAB_SILVER_GRAMS * 1);
  });

  it('is zero when the price for the chosen basis is missing or invalid', () => {
    expect(nisabAmount('gold', 0, 1)).toBe(0);
    expect(nisabAmount('gold', Number.NaN, 1)).toBe(0);
    expect(nisabAmount('silver', 80, -3)).toBe(0);
  });
});

describe('calculateZakat', () => {
  it('sums all asset categories', () => {
    const result = calculateZakat(
      inputs({ cash: 100, bank: 200, goldValue: 300, silverValue: 50, investments: 400, business: 500, receivables: 25 }),
      'silver'
    );
    expect(result.totalAssets).toBe(1575);
  });

  it('subtracts liabilities and never goes below zero', () => {
    expect(calculateZakat(inputs({ bank: 1000, liabilities: 250 }), 'silver').netWealth).toBe(750);
    expect(calculateZakat(inputs({ bank: 100, liabilities: 900 }), 'silver').netWealth).toBe(0);
  });

  it('charges 2.5% when net wealth meets nisab', () => {
    const result = calculateZakat(
      inputs({ bank: 10_000, silverPricePerGram: 1 }),
      'silver'
    );
    // 595 g × 1 = 595 nisab; 2.5% of 10,000 = 250.
    expect(result.nisab).toBe(595);
    expect(result.eligible).toBe(true);
    expect(result.due).toBe(250);
  });

  it('charges nothing below nisab', () => {
    const result = calculateZakat(
      inputs({ bank: 500, silverPricePerGram: 1 }),
      'silver'
    );
    expect(result.eligible).toBe(false);
    expect(result.due).toBe(0);
  });

  it('treats exactly reaching nisab as eligible', () => {
    const result = calculateZakat(inputs({ bank: 595, silverPricePerGram: 1 }), 'silver');
    expect(result.eligible).toBe(true);
    expect(result.due).toBeCloseTo(14.88, 2);
  });

  it('respects the selected basis', () => {
    const base = inputs({
      bank: 5000,
      goldPricePerGram: 80,
      silverPricePerGram: 1,
    });
    // Gold nisab: 85 × 80 = 6800 → below. Silver nisab: 595 → eligible.
    expect(calculateZakat(base, 'gold').eligible).toBe(false);
    expect(calculateZakat(base, 'silver').eligible).toBe(true);
  });

  it('never reports zakat due without a nisab price', () => {
    const result = calculateZakat(
      inputs({ bank: 1_000_000, goldPricePerGram: 0 }),
      'gold'
    );
    expect(result.nisab).toBe(0);
    expect(result.eligible).toBe(false);
    expect(result.due).toBe(0);
  });

  it('ignores invalid amounts instead of propagating NaN', () => {
    const result = calculateZakat(
      inputs({ bank: Number.NaN, cash: -50, receivables: 100 }),
      'silver'
    );
    expect(result.totalAssets).toBe(100);
    expect(Number.isFinite(result.due)).toBe(true);
  });
});

describe('parseAmount', () => {
  it('accepts numeric strings, commas and decimals', () => {
    expect(parseAmount('1,234.50')).toBe(1234.5);
    expect(parseAmount('42')).toBe(42);
  });

  it('maps empty, negative and junk input to zero', () => {
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('-5')).toBe(0);
    expect(parseAmount('abc')).toBe(0);
  });
});
