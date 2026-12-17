/**
 * Wires the page together. State lives in memory for this tab only.
 * No storage, no network, no URL updates.
 */

import { activeColumn, calculateSchedule, summarizeDebts } from "./calc.js";
import {
  addDebt,
  commitDebtName,
  createInitialState,
  debtToCalcInput,
  displayName,
  parseAge,
  removeDebt,
  setDebtField,
} from "./state.js";
import {
  createCard,
  fillCard,
  fillCurrencySelect,
  renderHeadline,
  syncCardChrome,
  syncCurrencyAddons,
} from "./render.js";

const state = createInitialState();
const debtsRoot = document.querySelector("#debts");
const addButton = document.querySelector("#add-debt");
const ageInput = document.querySelector("#age");
const currencySelect = document.querySelector("#currency");
const emptyNote = document.querySelector("#debts-empty");

fillCurrencySelect(currencySelect, state.currency);
for (const debt of state.debts) debtsRoot.append(createCard(debt));
paint();

ageInput.addEventListener("input", () => {
  state.age = ageInput.value;
  paint();
});

currencySelect.addEventListener("change", () => {
  state.currency = currencySelect.value;
  paint();
});

addButton.addEventListener("click", () => {
  const debt = addDebt(state);
  const card = createCard(debt);
  debtsRoot.append(card);
  paint();
  card.querySelector("[data-field=balance]")?.focus();
});

debtsRoot.addEventListener("namecommit", (event) => {
  const card = event.target.closest("[data-id]");
  if (!card) return;
  const debt = state.debts.find((item) => item.id === card.dataset.id);
  if (!debt) return;
  commitDebtName(debt, event.detail);
  syncCardChrome(card, debt);
  paint();
});

debtsRoot.addEventListener("input", onDebtEdit);
debtsRoot.addEventListener("change", onDebtEdit);

debtsRoot.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action=remove]");
  if (!button || !debtsRoot.contains(button)) return;
  const card = button.closest("[data-id]");
  if (!card) return;
  removeDebt(state, card.dataset.id);
  card.remove();
  paint();
  addButton.focus();
});

document.addEventListener(
  "wheel",
  (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === "number" && document.activeElement === target) {
      event.preventDefault();
    }
  },
  { passive: false },
);

function onDebtEdit(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const field = target.dataset.field;
  if (!field) return;
  const card = target.closest("[data-id]");
  if (!card) return;
  const debt = state.debts.find((item) => item.id === card.dataset.id);
  if (!debt) return;
  setDebtField(debt, field, target.value);
  syncCardChrome(card, debt);
  paint();
}

function paint() {
  syncCurrencyAddons(document, state.currency);
  const today = localToday();
  const age = parseAge(state.age);
  const items = [];
  for (const debt of state.debts) {
    const card = debtsRoot.querySelector(`[data-id="${debt.id}"]`);
    const schedule = calculateSchedule(debtToCalcInput(debt, today));
    if (card) fillCard(card, debt, schedule, age, state.currency);
    items.push({ name: displayName(debt), column: activeColumn(schedule) });
  }
  emptyNote.hidden = state.debts.length > 0;
  renderHeadline(summarizeDebts(items), age);
}

function localToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
