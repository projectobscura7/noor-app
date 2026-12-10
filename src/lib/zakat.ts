/**
 * Zakat calculation (pure, client-safe).
 *
 * Nisab is the minimum zakatable wealth. It is commonly given as the value of
 * 85 g of gold or 595 g of silver; because the two thresholds differ, the
 * calculator lets the reader choose the basis (silver is the lower, more
 * inclusive threshold). Zakat is 2.5% of net zakatable wealth once it reaches
 * nisab and has been held for a lunar year.
 */

/** Nisab in grams of gold (the "gold standard" threshold). */
export const NISAB_GOLD_GRAMS = 85;
/** Nisab in grams of silver (the lower, more inclusive threshold). */
export const NISAB_SILVER_GRAMS = 595;
/** Zakat rate on zakatable wealth (1/40th). */
export const ZAKAT_RATE = 0.025;

export type NisabBasis = 'gold' | 'silver';

export interface ZakatAssets {
  /** Cash in hand and in wallets. */
  cash: number;
  /** Bank and savings balances. */
  bank: number;
  /** Current market value of gold held. */
  goldValue: number;
  /** Current market value of silver held. */
  silverValue: number;
  /** Shares, funds, crypto and other investments. */
  investments: number;
  /** Business inventory / goods for sale. */
  business: number;
  /** Money owed to you that is expected to be repaid. */
  receivables: number;
}

export interface ZakatInputs extends ZakatAssets {
  /** Debts and obligations due now. */
  liabilities: number;
  /** Price of gold per gram in the chosen currency. */
  goldPricePerGram: number;
  /** Price of silver per gram in the chosen currency. */
  silverPricePerGram: number;
}

export interface ZakatResult {
  /** Sum of all zakatable assets. */
  totalAssets: number;
  /** Assets minus liabilities, never below zero. */
  netWealth: number;
  /** Nisab threshold for the chosen basis; 0 when no valid price is given. */
  nisab: number;
  /** Zakat due (2.5% of net wealth) when eligible, otherwise 0. */
  due: number;
  /** True when net wealth reaches a positive nisab threshold. */
  eligible: boolean;
}

/** Treat missing, negative, non-finite and whitespace amounts as zero. */
function amount(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function nisabAmount(
  basis: NisabBasis,
  goldPricePerGram: number,
  silverPricePerGram: number
): number {
  const grams = basis === 'gold' ? NISAB_GOLD_GRAMS : NISAB_SILVER_GRAMS;
  const price = amount(basis === 'gold' ? goldPricePerGram : silverPricePerGram);
  return grams * price;
}

export function calculateZakat(inputs: ZakatInputs, basis: NisabBasis): ZakatResult {
  const totalAssets =
    amount(inputs.cash) +
    amount(inputs.bank) +
    amount(inputs.goldValue) +
    amount(inputs.silverValue) +
    amount(inputs.investments) +
    amount(inputs.business) +
    amount(inputs.receivables);

  const netWealth = Math.max(0, totalAssets - amount(inputs.liabilities));
  const nisab = nisabAmount(basis, inputs.goldPricePerGram, inputs.silverPricePerGram);
  // A zero nisab means the price was not entered: never report zakat as due
  // without a threshold to compare against.
  const eligible = nisab > 0 && netWealth >= nisab;
  const due = eligible ? Math.round(netWealth * ZAKAT_RATE * 100) / 100 : 0;

  return { totalAssets, netWealth, nisab, due, eligible };
}

/** Parse a form-input string into a non-negative amount (invalid → 0). */
export function parseAmount(value: string): number {
  const parsed = Number.parseFloat(value.replace(/,/g, ''));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}
