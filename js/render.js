/**
 * DOM rendering. Reads state and calculation results; does not own the maths.
 */

import { ageAtPayoff } from "./calc.js";
import {
  CURRENCIES,
  currencyById,
  formatAge,
  formatAmount,
  formatCount,
  formatDate,
  formatDateParts,
  formatDuration,
  formatList,
  formatTimeUntil,
  payoffAgeInYears,
} from "./format.js";
import { DEBT_TYPES, FREQUENCIES, displayName, typeHasOffset, typeLabel } from "./state.js";

const PERIOD_LABEL = {
  Weekly: "week",
  Fortnightly: "fortnight",
  Monthly: "month",
};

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

function field(labelText, control, { wide = false } = {}) {
  const labelled = control.matches?.("input, select, textarea")
    ? control
    : control.querySelector("input, select, textarea");
  const label = el("label", labelled?.id ? { for: labelled.id } : {});
  label.textContent = labelText;
  return el("div", { class: wide ? "field wide" : "field" }, label, control);
}

export function createCard(debt) {
  const typeId = `${debt.id}-type`;
  const balanceId = `${debt.id}-balance`;
  const rateId = `${debt.id}-rate`;
  const repaymentId = `${debt.id}-repayment`;
  const frequencyId = `${debt.id}-frequency`;
  const offsetId = `${debt.id}-offset`;
  const extraId = `${debt.id}-extra`;
  const extrasId = `${debt.id}-extras`;

  const typeSelect = el("select", { id: typeId, "data-field": "type" });
  for (const type of DEBT_TYPES) {
    const option = el("option", { value: type.id });
    option.textContent = type.label;
    option.selected = type.id === debt.type;
    typeSelect.append(option);
  }

  const frequencySelect = el("select", {
    id: frequencyId,
    "data-field": "frequency",
    "aria-label": "Repayment frequency",
  });
  for (const frequency of FREQUENCIES) {
    const option = el("option", { value: frequency.value });
    option.textContent = PERIOD_LABEL[frequency.value] ?? frequency.label;
    option.selected = frequency.value === debt.frequency;
    frequencySelect.append(option);
  }

  const offsetWrap = el(
    "div",
    { "data-offset-wrap": "true" },
    field("Offset", moneyControl(numberInput(offsetId, "offset"))),
  );
  offsetWrap.hidden = !typeHasOffset(debt.type);

  const extras = el(
    "div",
    { class: "extras wide", id: extrasId },
    offsetWrap,
    field("Extra repayment", moneyControl(numberInput(extraId, "extra"))),
  );
  extras.hidden = true;

  const extrasToggle = el("button", {
    type: "button",
    class: "extras-toggle wide",
    "aria-expanded": "false",
    "aria-controls": extrasId,
  });
  extrasToggle.textContent = "+ Add extra repayment";
  extrasToggle.addEventListener("click", () => {
    const open = extras.hidden;
    extras.hidden = !open;
    extrasToggle.setAttribute("aria-expanded", open ? "true" : "false");
    extrasToggle.textContent = open ? "Hide extra repayment" : extrasToggleLabel(debt);
    if (open) {
      const focusTarget = offsetWrap.hidden
        ? extras.querySelector("[data-field=extra]")
        : extras.querySelector("[data-field=offset]");
      focusTarget?.focus();
    }
  });

  const fields = el(
    "div",
    { class: "debt-fields" },
    field("Balance owing", moneyControl(numberInput(balanceId, "balance"))),
    field("Interest rate", rateControl(numberInput(rateId, "rate"))),
    field("Repayment", repayLine(moneyControl(numberInput(repaymentId, "repayment")), frequencySelect), { wide: true }),
    extrasToggle,
    extras,
  );

  const results = el("div", { class: "debt-results", id: `${debt.id}-results` });
  const remove = removeButton(debt);
  return el(
    "article",
    { class: "debt-card", "data-id": debt.id, "aria-labelledby": `${debt.id}-title` },
    nameBlock(debt, typeSelect),
    fields,
    results,
    remove,
  );
}

function extrasToggleLabel(debt) {
  const hasExtra = debt.extra.trim() !== "";
  const hasOffset = typeHasOffset(debt.type) && debt.offset.trim() !== "";
  return hasExtra || hasOffset ? "Extra repayment added" : "+ Add extra repayment";
}

function nameBlock(debt, typeSelect) {
  const nameId = `${debt.id}-name`;
  const editorId = `${debt.id}-identity`;
  const title = el("h3", { class: "debt-title", id: `${debt.id}-title` });
  title.textContent = displayName(debt);

  const edit = el("button", {
    type: "button",
    class: "name-edit",
    "aria-label": "Edit name and type",
    "aria-expanded": "false",
    "aria-controls": editorId,
  });
  edit.append(pencilIcon());
  const view = el("div", { class: "name-view" }, title, edit);

  const nameInput = el("input", {
    type: "text",
    id: nameId,
    class: "name-input",
    maxlength: "60",
    autocomplete: "off",
  });
  nameInput.placeholder = typeLabel(debt.type);
  nameInput.value = debt.name;

  const editor = el(
    "div",
    { class: "name-editor", id: editorId, hidden: true },
    field("Name", nameInput),
    field("Type", typeSelect),
  );
  const block = el("div", { class: "name-block" }, view, editor);

  const close = (commit, restoreFocus) => {
    const card = block.closest("[data-id]");
    if (!card || card.dataset.editingName !== "true") return;
    const value = nameInput.value;
    card.dataset.editingName = "false";
    editor.hidden = true;
    view.hidden = false;
    edit.setAttribute("aria-expanded", "false");
    if (commit) {
      card.dispatchEvent(new CustomEvent("namecommit", { bubbles: true, detail: value }));
    } else {
      nameInput.value = debt.name;
      title.textContent = displayName(debt);
      card.setAttribute("aria-labelledby", `${debt.id}-title`);
      card.removeAttribute("aria-label");
    }
    if (restoreFocus) edit.focus();
  };

  edit.addEventListener("click", () => {
    const card = block.closest("[data-id]");
    if (!card || card.dataset.editingName === "true") return;
    card.dataset.editingName = "true";
    nameInput.value = debt.name;
    nameInput.placeholder = typeLabel(debt.type);
    edit.setAttribute("aria-expanded", "true");
    card.removeAttribute("aria-labelledby");
    card.setAttribute("aria-label", displayName(debt));
    view.hidden = true;
    editor.hidden = false;
    nameInput.focus();
    if (nameInput.value) nameInput.select();
  });

  nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      close(true, true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close(false, true);
    }
  });
  typeSelect.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close(false, true);
    }
  });
  editor.addEventListener("focusout", (event) => {
    if (event.relatedTarget && editor.contains(event.relatedTarget)) return;
    const card = block.closest("[data-id]");
    setTimeout(() => {
      if (!card || card.dataset.editingName !== "true") return;
      if (editor.contains(document.activeElement)) return;
      close(true, false);
    }, 0);
  });

  return block;
}

function pencilIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute(
    "d",
    "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z",
  );
  svg.append(path);
  return svg;
}

function removeButton(debt) {
  const remove = el("button", {
    type: "button",
    class: "icon-button",
    "data-action": "remove",
    "aria-label": `Remove ${displayName(debt)}`,
  });
  remove.append(el("span", { "aria-hidden": "true" }, document.createTextNode("×")));
  return remove;
}

function moneyControl(input) {
  const addon = el("span", { class: "addon currency-addon", "aria-hidden": "true" });
  addon.hidden = true;
  return el("div", { class: "control" }, addon, input);
}

function rateControl(input) {
  const addon = el("span", { class: "addon addon-suffix", "aria-hidden": "true" });
  addon.textContent = "%";
  return el("div", { class: "control has-suffix" }, input, addon);
}

function repayLine(amount, frequency) {
  const per = el("span", { class: "per" });
  per.textContent = "per";
  return el("div", { class: "repay-line" }, amount, el("div", { class: "repay-period" }, per, frequency));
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
  card.querySelector("[data-action=remove]").setAttribute("aria-label", `Remove ${name}`);
  card.querySelector("[data-offset-wrap]").hidden = !typeHasOffset(debt.type);
  card.querySelector(".debt-title").textContent = name;
  const nameInput = card.querySelector(".name-input");
  if (nameInput) nameInput.placeholder = typeLabel(debt.type);
  const typeSelect = card.querySelector("[data-field=type]");
  if (typeSelect && typeSelect.value !== debt.type) typeSelect.value = debt.type;
  if (card.dataset.editingName === "true") {
    card.removeAttribute("aria-labelledby");
    const draft = nameInput?.value.trim();
    card.setAttribute("aria-label", draft || name);
  } else {
    card.removeAttribute("aria-label");
    card.setAttribute("aria-labelledby", `${debt.id}-title`);
  }
  const toggle = card.querySelector(".extras-toggle");
  const extras = card.querySelector(".extras");
  if (toggle && extras?.hidden) toggle.textContent = extrasToggleLabel(debt);
}

export function syncCurrencyAddons(root, currencyId) {
  const symbol = currencyById(currencyId).symbol;
  root.querySelectorAll(".currency-addon").forEach((addon) => {
    addon.textContent = symbol;
    addon.hidden = symbol === "";
    addon.parentElement.classList.toggle("has-prefix", symbol !== "");
  });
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
  const prompt = document.querySelector("#headline-prompt");
  const date = document.querySelector("#headline-date");
  const ageLine = document.querySelector("#headline-age");
  const note = document.querySelector("#headline-note");
  const sticky = document.querySelector("#sticky-summary");
  const stickyDate = document.querySelector("#sticky-date");
  const stickyAge = document.querySelector("#sticky-age");
  const copy = headlineCopy(summary, age);

  answer.classList.toggle("is-waiting", !copy.isDate);
  kicker.hidden = !copy.kicker;
  kicker.textContent = copy.kicker;
  prompt.hidden = !copy.prompt;
  fillHeadline(date, copy);
  ageLine.hidden = !copy.age;
  ageLine.textContent = copy.age;
  note.hidden = !copy.note;
  note.textContent = copy.note;
  sticky.hidden = !copy.isDate;
  document.body.classList.toggle("has-summary", copy.isDate);
  stickyDate.textContent = copy.plain;
  stickyAge.textContent = copy.age;
}

function fillHeadline(node, copy) {
  node.hidden = !copy.lead && !copy.emphasis;
  node.replaceChildren();
  if (copy.lead) node.append(document.createTextNode(copy.lead));
  if (copy.emphasis) {
    const emphasis = document.createElement("span");
    emphasis.className = "estimate-display";
    emphasis.textContent = copy.emphasis;
    node.append(emphasis);
  }
}

export function headlineCopy(summary, age) {
  if (summary.payableCount === 0) {
    if (summary.excluded.length > 0) {
      return {
        isDate: false,
        prompt: false,
        kicker: "Estimate",
        lead: "No debt-free date yet",
        emphasis: "",
        plain: "No debt-free date yet",
        age: "",
        note: `${exclusionSentence(summary.excluded)} Raise the payment above the interest to include ${summary.excluded.length === 1 ? "it" : "them"}.`,
      };
    }
    if (summary.invalid > 0) {
      return {
        isDate: false,
        prompt: false,
        kicker: "Estimate",
        lead: "Those amounts need another look",
        emphasis: "",
        plain: "Those amounts need another look",
        age: "",
        note: "Each balance, rate, repayment, offset, and extra needs to be zero or more.",
      };
    }
    return {
      isDate: false,
      prompt: true,
      kicker: "",
      lead: "",
      emphasis: "",
      plain: "",
      age: "",
      note: "Add your balance, interest rate, and repayment below to see yours.",
    };
  }

  const when = summary.monthOffset === 0
    ? `Today, ${formatDate(summary.payoffDate)}`
    : formatDate(summary.payoffDate);
  const timeLeft = `${formatTimeUntil(summary.monthOffset)} from now`;
  const parts = formatDateParts(summary.payoffDate);

  const bits = [];
  if (summary.payableCount > 1) {
    const list = formatList(summary.names);
    bits.push(summary.names.length > 1 ? `${list} are the last to finish.` : `${list} is the last to finish.`);
  }
  if (summary.excluded.length > 0) bits.push(exclusionSentence(summary.excluded));
  const note = bits.join(" ");

  if (age.status !== "ok") {
    return {
      isDate: true,
      prompt: false,
      kicker: "Estimated debt-free date",
      lead: summary.monthOffset === 0 ? when : parts.lead,
      emphasis: summary.monthOffset === 0 ? "" : parts.emphasis,
      plain: when,
      age: timeLeft,
      note,
    };
  }

  const years = payoffAgeInYears(age.years, summary.monthOffset);
  const plain = `You’ll be debt-free at ${years}`;
  return {
    isDate: true,
    prompt: false,
    kicker: "Estimate",
    lead: "You’ll be debt-free at ",
    emphasis: String(years),
    plain,
    age: `${when} • ${timeLeft}`,
    note,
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
