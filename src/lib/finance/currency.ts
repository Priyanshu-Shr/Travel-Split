export const SUPPORTED_CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
] as const;

export const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
  SGD: 'S$',
  THB: '฿',
  JPY: '¥',
};

export function getCurrencySymbol(currency: string): string {
  return CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency.toUpperCase()} `;
}

/**
 * Formats integer minor units (e.g. paise/cents) using Intl.NumberFormat.
 * INR automatically uses lakh grouping (e.g. ₹1,20,000).
 */
export function formatMoney(
  minorUnits: number,
  currency = 'INR',
  options?: { showSign?: boolean; alwaysShowDecimals?: boolean }
): string {
  const absMinor = Math.abs(minorUnits);
  const major = absMinor / 100;
  const hasCents = absMinor % 100 !== 0;
  const locale = currency.toUpperCase() === 'INR' ? 'en-IN' : 'en-US';

  let formatted: string;
  try {
    formatted = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency.toUpperCase(),
      minimumFractionDigits:
        options?.alwaysShowDecimals || hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    const sym = getCurrencySymbol(currency);
    formatted = `${sym}${major.toFixed(hasCents ? 2 : 0)}`;
  }

  if (minorUnits < 0) {
    return `−${formatted}`;
  }
  if (options?.showSign && minorUnits > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

/**
 * Parses a major-unit string/number (e.g. "1234.50") safely into integer minor units.
 */
export function parseMajorToMinor(input: string | number): number {
  const num = typeof input === 'number' ? input : Number(String(input).replace(/,/g, '').trim());
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('Amount must be a valid non-negative number.');
  }
  return Math.round(num * 100);
}

/**
 * X19 – Foreign-currency conversion: round(originalMinor * fxRate) once at save.
 */
export function convertToBaseMinor(originalMinor: number, fxRate: number): number {
  if (!Number.isInteger(originalMinor) || originalMinor <= 0) {
    throw new Error('Original amount must be a positive integer in minor units.');
  }
  if (!Number.isFinite(fxRate) || fxRate <= 0) {
    throw new Error('Exchange rate must be a positive number.');
  }
  return Math.round(originalMinor * fxRate);
}

/**
 * X4 – Build UPI payment deep-link (amount in major units with 2 decimals).
 */
export function buildUpiDeepLink(params: {
  upiId: string;
  payeeName: string;
  amountMinor: number;
  note?: string;
}): string {
  const major = (params.amountMinor / 100).toFixed(2);
  const url = new URL('upi://pay');
  url.searchParams.set('pa', params.upiId.trim());
  url.searchParams.set('pn', params.payeeName.trim());
  url.searchParams.set('am', major);
  url.searchParams.set('cu', 'INR');
  if (params.note) {
    url.searchParams.set('tn', params.note.trim());
  }
  return url.toString();
}
