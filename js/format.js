/**
 * Locale-aware presentation. Currency symbols are a label only.
 * Numbers and dates follow the browser language via Intl.
 */

/** Starting currency: the plain $ sign. A$ stays a separate choice. */
export const DEFAULT_CURRENCY_ID = "dollar";

export const CURRENCIES = [
  { id: "none", label: "No symbol", symbol: "" },
  { id: DEFAULT_CURRENCY_ID, label: "$", symbol: "$" },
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

/**
 * The spreadsheet can round a leftover fraction up to 12 months and still
 * keep the year count unchanged. Carry that into the next year for display.
 * The stored years and months are not changed.
 */
export function normalizeDuration(parts) {
  let years = parts.years;
  let months = parts.months;
  if (!Number.isFinite(years)) years = 0;
  if (!Number.isFinite(months)) months = 0;
  if (months >= 12 || months <= -12) {
    const carry = Math.trunc(months / 12);
    years += carry;
    months -= carry * 12;
  }
  return { years, months };
}

/** Years and months for the page. Zero parts are omitted. 12 months becomes another year. */
export function formatDuration(parts) {
  const { years, months } = normalizeDuration(parts);
  const bits = [];
  if (years !== 0) bits.push(`${years} ${Math.abs(years) === 1 ? "year" : "years"}`);
  if (months !== 0) bits.push(`${months} ${Math.abs(months) === 1 ? "month" : "months"}`);
  if (bits.length === 0) return "0 months";
  return bits.join(", ");
}

/** Whole years of age at payoff. Age is collected in years, so months are not shown. */
export function payoffAgeInYears(ageYears, monthOffset) {
  if (!Number.isFinite(ageYears) || ageYears < 0 || !Number.isFinite(monthOffset)) return null;
  return Math.floor(ageYears + monthOffset / 12);
}

/** Time from today until the payoff date, with the same year/month carry as other durations. */
export function formatTimeUntil(monthOffset) {
  if (!Number.isFinite(monthOffset)) return "";
  const years = Math.trunc(monthOffset / 12);
  const months = monthOffset - years * 12;
  return formatDuration({ years, months });
}

/** Split a formatted date so the year can be emphasised. The lead keeps its trailing separator. */
export function formatDateParts(date) {
  const year = new Intl.DateTimeFormat(undefined, { year: "numeric" }).format(date);
  const full = formatDate(date);
  if (full.endsWith(year)) return { lead: full.slice(0, -year.length), emphasis: year };
  return { lead: full, emphasis: "" };
}

/** Same wording as a duration. A payoff age of nothing yet stays “under 1 year old”. */
export function formatAge(parts) {
  if (!parts) return "";
  const normalized = normalizeDuration(parts);
  if (normalized.years === 0 && normalized.months === 0) return "under 1 year old";
  return formatDuration(normalized);
}
