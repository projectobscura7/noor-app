'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Coins,
  CreditCard,
  Gem,
  HandCoins,
  Info,
  Landmark,
  RotateCcw,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useI18nStore, useT } from '@/lib/i18n';
import {
  calculateZakat,
  parseAmount,
  NISAB_GOLD_GRAMS,
  NISAB_SILVER_GRAMS,
  type NisabBasis,
} from '@/lib/zakat';

const STORAGE_KEY = 'noor-zakat-v1';

const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'TRY', 'AZN', 'RUB', 'SAR', 'AED',
  'PKR', 'BDT', 'IDR', 'MYR', 'KZT',
] as const;

type Currency = (typeof CURRENCIES)[number];

interface ZakatForm {
  goldPrice: string;
  silverPrice: string;
  cash: string;
  bank: string;
  goldValue: string;
  silverValue: string;
  investments: string;
  business: string;
  receivables: string;
  liabilities: string;
}

const EMPTY_FORM: ZakatForm = {
  goldPrice: '',
  silverPrice: '',
  cash: '',
  bank: '',
  goldValue: '',
  silverValue: '',
  investments: '',
  business: '',
  receivables: '',
  liabilities: '',
};

interface PersistedState {
  basis?: NisabBasis;
  currency?: Currency;
  form?: Partial<ZakatForm>;
}

function loadPersisted(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedState) : {};
  } catch {
    return {};
  }
}

export default function ZakatView() {
  const t = useT();
  const locale = useI18nStore((s) => s.locale);

  const [basis, setBasis] = useState<NisabBasis>('silver');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [form, setForm] = useState<ZakatForm>(EMPTY_FORM);
  const [ready, setReady] = useState(false);

  // Hydration-safe: persisted values are applied after mount.
  useEffect(() => {
    const persisted = loadPersisted();
    if (persisted.basis === 'gold' || persisted.basis === 'silver') {
      setBasis(persisted.basis);
    }
    if (persisted.currency && (CURRENCIES as readonly string[]).includes(persisted.currency)) {
      setCurrency(persisted.currency);
    }
    const savedForm = persisted.form;
    if (savedForm) {
      setForm((current) => ({ ...current, ...pickStrings(savedForm) }));
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ basis, currency, form }));
    } catch {
      // Storage may be unavailable (private mode); the calculator still works.
    }
  }, [ready, basis, currency, form]);

  const result = useMemo(
    () =>
      calculateZakat(
        {
          cash: parseAmount(form.cash),
          bank: parseAmount(form.bank),
          goldValue: parseAmount(form.goldValue),
          silverValue: parseAmount(form.silverValue),
          investments: parseAmount(form.investments),
          business: parseAmount(form.business),
          receivables: parseAmount(form.receivables),
          liabilities: parseAmount(form.liabilities),
          goldPricePerGram: parseAmount(form.goldPrice),
          silverPricePerGram: parseAmount(form.silverPrice),
        },
        basis
      ),
    [form, basis]
  );

  const format = useMemo(() => {
    const formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    });
    return (value: number) => formatter.format(value);
  }, [locale, currency]);

  const basisPriceKey = basis === 'gold' ? 'goldPrice' : 'silverPrice';
  const nisabGrams = basis === 'gold' ? NISAB_GOLD_GRAMS : NISAB_SILVER_GRAMS;
  const progress = result.nisab > 0
    ? Math.min(100, Math.round((result.netWealth / result.nisab) * 100))
    : 0;

  const setField = (key: keyof ZakatForm) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const handleReset = () => {
    setForm(EMPTY_FORM);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const moneyField = (
    key: keyof ZakatForm,
    label: string,
    icon: React.ReactNode,
    id: string
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={form[key]}
        onChange={(event) => setField(key)(event.target.value)}
        placeholder="0"
      />
    </div>
  );

  return (
    <div className="h-full overflow-y-auto reader-scroll">
      <div className="mx-auto w-full max-w-2xl px-4 py-6 pb-24 sm:px-6 space-y-4">
        <header className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shrink-0">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold">{t('zakat.title')}</h1>
            <p className="text-sm text-muted-foreground">{t('zakat.subtitle')}</p>
          </div>
        </header>

        {/* Nisab basis + currency */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">{t('zakat.basis')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('zakat.basis')}>
              {(['gold', 'silver'] as const).map((option) => (
                <Button
                  key={option}
                  type="button"
                  variant={basis === option ? 'default' : 'outline'}
                  className={basis === option ? 'bg-amber-700 hover:bg-amber-800 text-white' : ''}
                  aria-pressed={basis === option}
                  onClick={() => setBasis(option)}
                >
                  {option === 'gold' ? t('zakat.gold') : t('zakat.silver')}
                  {option === 'gold'
                    ? ` — ${NISAB_GOLD_GRAMS} g`
                    : ` — ${NISAB_SILVER_GRAMS} g`}
                </Button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {moneyField(
                basisPriceKey,
                basis === 'gold' ? t('zakat.goldPrice') : t('zakat.silverPrice'),
                <Coins className="h-3.5 w-3.5" />,
                'zakat-price'
              )}
              <div className="space-y-1.5">
                <Label htmlFor="zakat-currency" className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Wallet className="h-3.5 w-3.5" />
                  {t('zakat.currency')}
                </Label>
                <Select value={currency} onValueChange={(value) => setCurrency(value as Currency)}>
                  <SelectTrigger id="zakat-currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">{t('zakat.priceHint')}</p>
          </CardContent>
        </Card>

        {/* Assets */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">{t('zakat.assets')}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {moneyField('cash', t('zakat.cash'), <Wallet className="h-3.5 w-3.5" />, 'zakat-cash')}
            {moneyField('bank', t('zakat.bank'), <Landmark className="h-3.5 w-3.5" />, 'zakat-bank')}
            {moneyField('goldValue', t('zakat.goldValue'), <Gem className="h-3.5 w-3.5" />, 'zakat-gold-value')}
            {moneyField('silverValue', t('zakat.silverValue'), <Gem className="h-3.5 w-3.5" />, 'zakat-silver-value')}
            {moneyField('investments', t('zakat.investments'), <TrendingUp className="h-3.5 w-3.5" />, 'zakat-investments')}
            {moneyField('business', t('zakat.business'), <Store className="h-3.5 w-3.5" />, 'zakat-business')}
            {moneyField('receivables', t('zakat.receivables'), <HandCoins className="h-3.5 w-3.5" />, 'zakat-receivables')}
          </CardContent>
        </Card>

        {/* Liabilities */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">{t('zakat.liabilities')}</CardTitle>
          </CardHeader>
          <CardContent>
            {moneyField('liabilities', t('zakat.debts'), <CreditCard className="h-3.5 w-3.5" />, 'zakat-debts')}
          </CardContent>
        </Card>

        {/* Result */}
        <Card className="border-amber-200/60 dark:border-amber-900/40">
          <CardContent className="p-4 space-y-3" aria-live="polite">
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{t('zakat.totalAssets')}</span>
                <span className="font-medium tabular-nums" id="zakat-total-assets">{format(result.totalAssets)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{t('zakat.netWealth')}</span>
                <span className="font-medium tabular-nums" id="zakat-net-wealth">{format(result.netWealth)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">
                  {t('zakat.nisab')} · {nisabGrams} g
                </span>
                <span className="font-medium tabular-nums" id="zakat-nisab">{format(result.nisab)}</span>
              </div>
            </div>

            <Progress value={progress} aria-label={t('zakat.nisab')} />

            <Separator />

            {result.eligible ? (
              <div className="text-center space-y-1">
                <p className="text-xs text-muted-foreground">{t('zakat.due')}</p>
                <p className="text-3xl font-bold text-amber-700 dark:text-amber-400 tabular-nums" id="zakat-due">
                  {format(result.due)}
                </p>
                <p className="text-[11px] text-muted-foreground">{t('zakat.eligible')}</p>
              </div>
            ) : (
              <p className="text-center text-sm text-muted-foreground" id="zakat-below">
                {t('zakat.belowNisab')}
              </p>
            )}
          </CardContent>
        </Card>

        <div className="flex items-start gap-2 rounded-lg bg-muted/40 p-3">
          <Info className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-[11px] leading-relaxed text-muted-foreground">{t('zakat.disclaimer')}</p>
        </div>

        <Button variant="outline" className="w-full" onClick={handleReset}>
          <RotateCcw className="h-4 w-4 me-2" />
          {t('zakat.reset')}
        </Button>
      </div>
    </div>
  );
}

/** Keep only string fields from a persisted partial form. */
function pickStrings(form: Partial<ZakatForm>): Partial<ZakatForm> {
  const result: Partial<ZakatForm> = {};
  for (const key of Object.keys(EMPTY_FORM) as (keyof ZakatForm)[]) {
    const value = form[key];
    if (typeof value === 'string') result[key] = value;
  }
  return result;
}
