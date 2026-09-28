/**
 * Common Number & Currency Formatter for Field Client
 */

/**
 * Format any number or integer with dot thousands separator (e.g. 1000 -> "1.000").
 * Supports optional decimal places with comma separator (e.g. 54.1 -> "54,1").
 */
export function formatNumber(val, decimals = null) {
  if (val == null || val === '') return '0';
  const num = Number(val);
  if (isNaN(num)) return '0';

  if (decimals !== null && decimals >= 0) {
    const fixed = num.toFixed(decimals);
    const [intPart, decPart] = fixed.split('.');
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return decPart ? `${formattedInt},${decPart}` : formattedInt;
  }

  if (num % 1 !== 0) {
    const parts = num.toString().split('.');
    const formattedInt = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${formattedInt},${parts[1]}`;
  }

  return Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Format nominal amount with optional currency prefix.
 * e.g. formatNominal(1000) => "1.000", formatNominal(1000, true) => "Rp 1.000"
 */
export function formatNominal(val, withCurrency = false) {
  const formatted = formatNumber(val);
  return withCurrency ? `Rp ${formatted}` : formatted;
}

/**
 * Parse a formatted string like "1.000.000" or "Rp 1.000" back to a plain number (e.g. 1000000).
 */
export function parseFormattedNumber(str) {
  if (str == null) return 0;
  if (typeof str === 'number') return str;
  const cleaned = str.toString().replace(/[^0-9,-]/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

/**
 * Format currency amount with "Rp " prefix and dot thousand separator.
 * e.g. formatCurrency(1000) => "Rp 1.000"
 */
export function formatCurrency(amount) {
  if (amount == null || amount === '' || isNaN(amount)) return 'Rp 0';
  const num = Math.round(Number(amount));
  return 'Rp ' + formatNumber(num);
}
