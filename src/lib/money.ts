import type { Currency } from './types';

const formatters = new Map<string, Intl.NumberFormat>();

function fmt(currency: Currency, fraction: boolean) {
  const key = currency + fraction;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency,
      minimumFractionDigits: fraction ? 2 : 0,
      maximumFractionDigits: fraction ? 2 : 0,
    });
    formatters.set(key, f);
  }
  return f;
}

/** Kuruşu para birimi metnine çevirir: 125050 → "₺1.250,50" */
export function formatMoney(kurus: number, currency: Currency = 'TRY', opts: { compact?: boolean; sign?: boolean } = {}) {
  // Bölme yalnızca gösterim için yapılır; hesaplar her zaman tam sayı kuruşla yürür.
  let text: string;
  if (opts.compact && Math.abs(kurus) >= 1_000_000_00) {
    text = new Intl.NumberFormat('tr-TR', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(kurus / 100);
  } else if (opts.compact) {
    text = fmt(currency, false).format(Math.round(kurus / 100));
  } else {
    text = fmt(currency, kurus % 100 !== 0).format(kurus / 100);
  }
  if (opts.sign && kurus > 0) text = '+' + text;
  return text;
}

export function formatNumber(n: number, digits = 0) {
  return new Intl.NumberFormat('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

export function formatPercent(ratio: number, digits = 0) {
  if (!isFinite(ratio)) return '—';
  return '%' + formatNumber(ratio * 100, digits);
}

/** Kullanıcının yazdığı tutarı kuruşa çevirir. "1.250,50" / "1250,5" / "1250.50" / "1.250" desteklenir. */
export function parseMoney(input: string): number | null {
  let s = input.trim().replace(/[₺$€£\s]/g, '').replace(/TL$/i, '');
  if (!s) return null;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  const kurus = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  return Number.isSafeInteger(kurus) ? kurus : null;
}

/** Kuruşu form alanında gösterilecek metne çevirir: 125050 → "1.250,50" */
export function kurusToInput(kurus: number) {
  const whole = Math.trunc(kurus / 100);
  const frac = Math.abs(kurus % 100);
  return formatNumber(whole) + (frac ? ',' + String(frac).padStart(2, '0') : '');
}

export function currencySymbol(c: Currency) {
  return { TRY: '₺', USD: '$', EUR: '€', GBP: '£' }[c];
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
