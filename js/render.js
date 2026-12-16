/**
 * DOM rendering. Reads state and calculation results; does not own the maths.
 */

import { ageAtPayoff } from "./calc.js";
import {
  CURRENCIES,
  formatAge,
  formatAmount,
  formatCount,
  formatDate,
  formatDuration,
  formatList,
} from "./format.js";
import { DEBT_TYPES, FREQUENCIES, displayName, typeHasOffset } from "./state.js";

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child == null) continue;
    node.append(child);
  }
  return node;
}

function field(labelText, control, hintText, hintId) {
  const label = el("label", { for: control.id });
  label.textContent = labelText;
  const wrap = el("div", { class: "field" }, label, control);
  if (hintText) {
    control.setAttribute("aria-describedby", hintId);
    const hint = el("p", { class: "hint", id: hintId });
    hint.textContent = hintText;
    wrap.append(hint);
  }
  return wrap;
}

export function createCard(debt) {
  const nameId = `${debt.id}-name`;
  const typeId = `${debt.id}-type`;
  const balanceId = `${debt.id}-balance`;
  const rateId = `${debt.id}-rate`;
  const repaymentId = `${debt.id}-repayment`;
  const frequencyId = `${debt.id}-frequency`;
  const offsetId = `${debt.id}-offset`;
  const extraId = `${debt.id}-extra`;

  const nameInput = el("input", {
    id: nameId,
    type: "text",
    "data-field": "name",
    autocomplete: "off",
    maxlength: "60",
    value: debt.name,
  });
  nameInput.value = debt.name;

  const typeSelect = el("select", { id: typeId, "data-field": "type" });
  for (const type of DEBT_TYPES) {
    const option = el("option", { value: type.id });
    option.textContent = type.label;
    option.selected = type.id === debt.type;
    typeSelect.append(option);
  }

  const balanceInput = numberInput(balanceId, "balance");
  const rateInput = numberInput(rateId, "rate");
  const repaymentInput = numberInput(repaymentId, "repayment");

  const frequencySelect = el("select", { id: frequencyId, "data-field": "frequency" });
  for (const frequency of FREQUENCIES) {
    const option = el("option", { value: frequency.value });
    option.textContent = frequency.label;
    option.selected = frequency.value === debt.frequency;
    frequencySelect.append(option);
  }

  const offsetInput = numberInput(offsetId, "offset");
  const extraInput = numberInput(extraId, "extra");

  const title = el("h3", { class: "debt-title", id: `${debt.id}-title` });
  title.textContent = displayName(debt);

  const remove = el("button", {
    type: "button",
    class: "icon-button",
    "data-action": "remove",
    "aria-label": `Remove ${displayName(debt)}`,
  });
  remove.append(el("span", { "aria-hidden": "true" }, document.createTextNode("×")));

  const offsetWrap = el(
    "div",
    { class: "col-12 col-md-6", "data-offset-wrap": "true" },
    field(
      "Offset balance",
      offsetInput,
      "Home loans only. Treated as a fixed amount that lowers the balance interest is charged on. Leave blank for none.",
      `${debt.id}-offset-hint`,
    ),
  );
  offsetWrap.hidden = !typeHasOffset(debt.type);

  const fields = el(
    "div",
    { class: "row g-3 debt-fields" },
    el("div", { class: "col-12 col-md-7" }, field("Name", nameInput)),
    el("div", { class: "col-12 col-md-5" }, field("Type", typeSelect)),
    el("div", { class: "col-12 col-md-6" }, field("Balance owing", balanceInput)),
    el(
      "div",
      { class: "col-12 col-md-6" },
      field("Interest rate (% per year)", rateInput, "For 6.2%, enter 6.2.", `${debt.id}-rate-hint`),
    ),
    el("div", { class: "col-12 col-md-6" }, field("Repayment each payment", repaymentInput)),
    el(
      "div",
      { class: "col-12 col-md-6" },
      field(
        "Repayment frequency",
        frequencySelect,
        "Weekly is 52 payments a year, fortnightly is 26, monthly is 12.",
        `${debt.id}-frequency-hint`,
      ),
    ),
    offsetWrap,
    el(
      "div",
      { class: "col-12 col-md-6" },
      field(
        "Extra repayment each payment",
        extraInput,
        "Added to every repayment. Leave blank if you are not paying extra.",
        `${debt.id}-extra-hint`,
      ),
    ),
  );

  const results = el("div", { class: "debt-results", id: `${debt.id}-results` });
  return el(
    "article",
    { class: "debt-card", "data-id": debt.id, "aria-labelledby": `${debt.id}-title` },
    title,
    fields,
    results,
    remove,
  );
}

function numberInput(id, fieldName) {
  const input = el("input", {
    id,
    type: "number",
    inputmode: "decimal",
    min: "0",
    step: "any",
    "data-field": fieldName,
    autocomplete: "off",
  });
  return input;
}

export function syncCardChrome(card, debt) {
  const name = displayName(debt);
  card.querySelector(".debt-title").textContent = name;
  card.querySelector("[data-action=remove]").setAttribute("aria-label", `Remove ${name}`);
  const nameInput = card.querySelector("[data-field=name]");
  if (document.activeElement !== nameInput) nameInput.value = debt.name;
  card.querySelector("[data-offset-wrap]").hidden = !typeHasOffset(debt.type);
}

export function fillCard(card, debt, schedule, age, currencyId) {
  const results = card.querySelector(".debt-results");
  results.replaceChildren();

  if (schedule.status === "incomplete") {
    results.append(message("Enter a balance, an interest rate, and a repayment.", "prompt"));
    return;
  }
  if (schedule.status === "invalid") {
    results.append(message("Use zero or a positive number for each amount.", "warning"));
    return;
  }

  const planned = schedule.withExtra;
  if (planned.status === "too-low") {
    const extraOn = optionalExtra(debt) > 0;
    const text = extraOn
      ? "This repayment doesn’t cover the interest, even with the extra amount, so the balance would not come down. There isn’t a payoff date until the payment is higher than the interest each period."
      : "This repayment doesn’t cover the interest, so the balance would grow instead of falling. Raise the repayment, or add an extra amount, to see a payoff date.";
    results.append(message(text, "warning"));
    return;
  }

  const rows = el("dl", { class: "result-list" });
  if (schedule.balanceUsed === 0) {
    addRow(rows, "Payoff", "Paid off today. The offset covers the balance, or there is nothing left owing.");
  } else {
    addRow(rows, "Repayments left", formatCount(planned.payments));
    addRow(rows, "Time left", formatDuration(planned.yearsMonths));
    addRow(rows, "Payoff date", formatDate(planned.payoffDate));
  }

  if (age.status === "ok") {
    const parts = ageAtPayoff(age.years, planned.monthOffset);
    addRow(rows, "Age at payoff", formatAge(parts));
  }
  if (schedule.balanceUsed !== 0) {
    addRow(rows, "Interest still to pay", formatAmount(planned.interest, currencyId));
  }
  results.append(rows);

  const extra = optionalExtra(debt);
  if (extra > 0 && schedule.balanceUsed !== 0 && schedule.base.status === "ok" && schedule.timeSaved) {
    const comparison = el("div", { class: "comparison" });
    const lead = el("p", { class: "comparison-lead" });
    lead.textContent = `${formatDuration(schedule.timeSaved)} sooner with the extra repayment.`;
    comparison.append(lead);
    const saved = el("p");
    saved.textContent = `Interest saved: ${formatAmount(schedule.interestSaved, currencyId)}.`;
    comparison.append(saved);
    const without = el("p");
    without.textContent = `Without the extra, the payoff date would be ${formatDate(schedule.base.payoffDate)}.`;
    comparison.append(without);
    results.append(comparison);
  } else if (extra > 0 && schedule.base.status === "too-low") {
    results.append(
      message(
        "The regular repayment on its own doesn’t cover the interest. The extra amount is what pays this debt off, so there isn’t an earlier date to compare.",
        "note",
      ),
    );
  }
}

function optionalExtra(debt) {
  const text = debt.extra.trim();
  if (text === "") return 0;
  const value = Number(text);
  return Number.isFinite(value) ? value : 0;
}

function addRow(list, term, value) {
  const group = el("div");
  const dt = el("dt");
  dt.textContent = term;
  const dd = el("dd");
  dd.textContent = value;
  group.append(dt, dd);
  list.append(group);
}

function message(text, kind) {
  const node = el("p", { class: kind === "warning" ? "warning" : kind === "note" ? "note" : "prompt" });
  if (kind === "warning") node.setAttribute("role", "status");
  node.textContent = text;
  return node;
}

export function renderHeadline(summary, age) {
  const answer = document.querySelector("#answer");
  const kicker = document.querySelector("#answer-kicker");
  const date = document.querySelector("#headline-date");
  const ageLine = document.querySelector("#headline-age");
  const note = document.querySelector("#headline-note");
  const sticky = document.querySelector("#sticky-summary");
  const stickyDate = document.querySelector("#sticky-date");
  const stickyAge = document.querySelector("#sticky-age");
  const copy = headlineCopy(summary, age);

  answer.classList.toggle("is-waiting", !copy.isDate);
  kicker.textContent = copy.kicker;
  date.textContent = copy.date;
  ageLine.textContent = copy.age;
  note.textContent = copy.note;
  sticky.hidden = !copy.isDate;
  document.body.classList.toggle("has-summary", copy.isDate);
  stickyDate.textContent = copy.date;
  stickyAge.textContent = copy.age;
}

export function headlineCopy(summary, age) {
  if (summary.payableCount === 0) {
    if (summary.excluded.length > 0) {
      return {
        isDate: false,
        kicker: "Not yet",
        date: "No debt-free date yet",
        age: "",
        note: `${exclusionSentence(summary.excluded)} Raise the payment above the interest to include ${summary.excluded.length === 1 ? "it" : "them"}.`,
      };
    }
    if (summary.invalid > 0) {
      return {
        isDate: false,
        kicker: "Check the amounts",
        date: "Those amounts need another look",
        age: "",
        note: "Each balance, rate, repayment, offset, and extra needs to be zero or more.",
      };
    }
    return {
      isDate: false,
      kicker: "Estimate",
      date: "Your debt-free date will show here",
      age: "",
      note: "Add a balance, a yearly interest rate, and a repayment on a debt.",
    };
  }

  const when = summary.monthOffset === 0
    ? `Today, ${formatDate(summary.payoffDate)}`
    : formatDate(summary.payoffDate);

  let ageText = "";
  if (age.status === "ok") {
    ageText = `You’ll be ${formatAge(ageAtPayoff(age.years, summary.monthOffset))}.`;
  } else if (age.status === "invalid") {
    ageText = "Enter an age from 0 to 130 to see how old you’ll be.";
  } else {
    ageText = "Enter your age to see how old you’ll be.";
  }

  const bits = [];
  if (summary.payableCount > 1) {
    const list = formatList(summary.names);
    bits.push(summary.names.length > 1 ? `${list} are the last to finish.` : `${list} is the last to finish.`);
  }
  if (summary.excluded.length > 0) bits.push(exclusionSentence(summary.excluded));

  return {
    isDate: true,
    kicker: "Debt-free",
    date: when,
    age: ageText,
    note: bits.join(" "),
  };
}

function exclusionSentence(items) {
  const list = formatList(items.map((item) => item.name));
  if (items.length === 1) {
    return `${list} isn’t included, because its repayment doesn’t cover the interest.`;
  }
  return `${list} aren’t included, because their repayments don’t cover the interest.`;
}

export function fillCurrencySelect(select, selectedId) {
  select.replaceChildren();
  for (const currency of CURRENCIES) {
    const option = el("option", { value: currency.id });
    option.textContent = currency.label;
    option.selected = currency.id === selectedId;
    select.append(option);
  }
}
