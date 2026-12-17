// Interface output is fixed to en-US. Content output takes the content's own locale.
const INTERFACE_LOCALE = 'en-US';

export function formatDate(
  value: Date,
  locale: string = INTERFACE_LOCALE,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
): string {
  return new Intl.DateTimeFormat(locale, options).format(value);
}

export function formatNumber(value: number, locale: string = INTERFACE_LOCALE): string {
  return new Intl.NumberFormat(locale).format(value);
}

// The amount is in major units (for example 12.5 for 12.50 USD).
export function formatCurrency(
  amount: number,
  currency: string,
  locale: string = INTERFACE_LOCALE,
): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
}
