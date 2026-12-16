/**
 * Locale-aware presentation. Currency symbols are a label only.
 * Numbers and dates follow the browser language via Intl.
 */

export const CURRENCIES = [
  { id: "none", label: "No symbol", symbol: "" },
  { id: "dollar", label: "$", symbol: "$" },
  { id: "nzd", label: "NZ$", symbol: "NZ$" },
  { id: "aud", label: "A$", symbol: "A$" },
  { id: "usd", label: "US$", symbol: "US$" },
  { id: "cad", label: "C$", symbol: "C$" },
  { id: "gbp", label: "£", symbol: "£" },
  { id: "eur", label: "€", symbol: "€" },
  { id: "jpy", label: "¥", symbol: "¥" },
  { id: "inr", label: "₹", symbol: "₹" },
  { id: "krw", label: "₩", symbol: "₩" },
  { id: "zar", label: "R", symbol: "R" },
  { id: "kr", label: "kr", symbol: "kr" },
];

export function currencyById(id) {
  return CURRENCIES.find((item) => item.id === id) ?? CURRENCIES[0];
}

function numberFormat(digits) {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatCount(value) {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatAmount(value, currencyId) {
  const text = numberFormat(2).format(value);
  const symbol = currencyById(currencyId).symbol;
  if (!symbol) return text;
  return /[A-Za-z]$/.test(symbol) ? `${symbol} ${text}` : `${symbol}${text}`;
}

export function formatDate(date) {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatList(items) {
  if (items.length === 0) return "";
  if (typeof Intl.ListFormat === "function") {
    return new Intl.ListFormat(undefined, { type: "conjunction", style: "long" }).format(items);
  }
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Sheet-style duration. Both parts are kept, so a month count of 12 stays visible. */
export function formatDuration(parts) {
  const years = parts.years;
  const months = parts.months;
  const yearLabel = Math.abs(years) === 1 ? "year" : "years";
  const monthLabel = Math.abs(months) === 1 ? "month" : "months";
  return `${years} ${yearLabel}, ${months} ${monthLabel}`;
}

export function formatAge(parts) {
  if (!parts) return "";
  const { years, months } = parts;
  if (years === 0 && months === 0) return "under 1 year old";
  if (months === 0) {
    return `${years} ${years === 1 ? "year" : "years"} old`;
  }
  if (years === 0) {
    return `${months} ${months === 1 ? "month" : "months"} old`;
  }
  const yearLabel = years === 1 ? "year" : "years";
  const monthLabel = months === 1 ? "month" : "months";
  return `${years} ${yearLabel}, ${months} ${monthLabel}`;
}
