/**
 * In-memory page state. Nothing here is written to storage or the URL.
 */

import { DEFAULT_CURRENCY_ID } from "./format.js";

export const DEBT_TYPES = [
  { id: "home", label: "Home loan", offset: true },
  { id: "credit", label: "Credit card", offset: false },
  { id: "car", label: "Car loan", offset: false },
  { id: "personal", label: "Personal loan", offset: false },
  { id: "other", label: "Other", offset: false },
];

export const FREQUENCIES = [
  { value: "Weekly", label: "Weekly" },
  { value: "Fortnightly", label: "Fortnightly" },
  { value: "Monthly", label: "Monthly" },
];

const ADD_CYCLE = ["home", "credit", "car", "personal", "other"];

export function typeHasOffset(type) {
  const match = DEBT_TYPES.find((item) => item.id === type);
  return match ? match.offset : false;
}

export function typeLabel(type) {
  const match = DEBT_TYPES.find((item) => item.id === type);
  return match ? match.label : "Debt";
}

export function displayName(debt) {
  const typed = debt.name.trim();
  return typed || typeLabel(debt.type);
}

export function createDebt(id, type = "home") {
  const safeType = DEBT_TYPES.some((item) => item.id === type) ? type : "home";
  return {
    id: String(id),
    type: safeType,
    name: typeLabel(safeType),
    nameTouched: false,
    balance: "",
    rate: "",
    repayment: "",
    frequency: "Monthly",
    offset: "",
    extra: "",
  };
}

export function createInitialState() {
  return {
    age: "",
    currency: DEFAULT_CURRENCY_ID,
    nextId: 2,
    debts: [createDebt("d1", "home")],
  };
}

export function addDebt(state) {
  const type = ADD_CYCLE[state.debts.length % ADD_CYCLE.length];
  const debt = createDebt(`d${state.nextId}`, type);
  state.nextId += 1;
  state.debts.push(debt);
  return debt;
}

export function removeDebt(state, id) {
  state.debts = state.debts.filter((debt) => debt.id !== id);
}

/** Save a renamed debt. A blank name returns to the type’s default and follows later type changes. */
export function commitDebtName(debt, raw) {
  const trimmed = String(raw ?? "").trim();
  if (trimmed === "") {
    debt.name = typeLabel(debt.type);
    debt.nameTouched = false;
    return;
  }
  debt.name = trimmed;
  debt.nameTouched = true;
}

export function setDebtField(debt, field, value) {
  if (field === "name") {
    debt.name = value;
    debt.nameTouched = true;
    return;
  }
  if (field === "type") {
    if (!DEBT_TYPES.some((item) => item.id === value)) return;
    const previous = typeLabel(debt.type);
    debt.type = value;
    if (!debt.nameTouched || debt.name.trim() === "" || debt.name === previous) {
      debt.name = typeLabel(value);
      debt.nameTouched = false;
    }
    return;
  }
  if (field in debt) debt[field] = value;
}

/** Blank required amounts stay null. Junk text stays null so the schedule is invalid. */
export function parseAmount(raw) {
  if (raw == null) return null;
  const text = String(raw).trim();
  if (text === "") return null;
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Blank optional amounts mean zero, matching the spreadsheet defaults. */
export function optionalAmount(raw) {
  if (raw == null || String(raw).trim() === "") return 0;
  return parseAmount(raw);
}

/**
 * Turn a percent entry into the decimal rate a percent-formatted spreadsheet
 * cell would store. "6.2" and "19.9" become the same doubles as 0.062 and 0.199.
 */
export function annualRateFromPercentInput(raw) {
  if (raw == null) return null;
  const text = String(raw).trim().replace(/%$/, "").trim();
  if (text === "") return null;
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  const digits = `${whole}${frac}`;
  const decimalPlaces = frac.length + 2;
  const padded = digits.padStart(decimalPlaces, "0");
  const cut = padded.length - decimalPlaces;
  const rate = Number(`${padded.slice(0, cut)}.${padded.slice(cut)}`);
  return Number.isFinite(rate) ? rate : null;
}

export function parseAge(raw) {
  const text = String(raw ?? "").trim();
  if (text === "") return { status: "empty" };
  if (!/^\d+(\.\d+)?$/.test(text)) return { status: "invalid" };
  const years = Number(text);
  if (!Number.isFinite(years) || years < 0 || years > 130) return { status: "invalid" };
  return { status: "ok", years };
}

export function debtToCalcInput(debt, today) {
  return {
    balance: parseAmount(debt.balance),
    annualRate: annualRateFromPercentInput(debt.rate),
    repayment: parseAmount(debt.repayment),
    frequency: debt.frequency,
    offset: typeHasOffset(debt.type) ? optionalAmount(debt.offset) : 0,
    extra: optionalAmount(debt.extra),
    today,
  };
}
