/**
 * Confirms js/calc.js against the Home Loan Payoff Calculator workbook.
 *
 * Expected values were produced by evaluating
 * reference/Home-Loan-Payoff-Calculator.xlsx (sheet "Payoff Calculator")
 * with the Python `formulas` library, which runs the sheet's own formulas:
 * NPER, EDATE, ROUND, INT, MOD, MAX, and TODAY(). TODAY() was 16 December 2026
 * (Excel serial 46372). Payoff serials below are the sheet's B18/C18 cells.
 *
 * The page passes `today` in, so this check fixes that date and does not
 * depend on the clock.
 */

import { createDebt, debtToCalcInput, annualRateFromPercentInput, addDebt, createInitialState, setDebtField, commitDebtName, displayName } from "../js/state.js";
import {
  activeColumn,
  ageAtPayoff,
  calculateSchedule,
  excelEdate,
  excelRound,
  paymentsLeft,
  summarizeDebts,
} from "../js/calc.js";
import { headlineCopy } from "../js/render.js";
import { currencyById, DEFAULT_CURRENCY_ID, formatAge, formatDate, formatDateParts, formatDuration, formatTimeUntil, payoffAgeInYears } from "../js/format.js";

const today = new Date(2026, 11, 16);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertClose(actual, expected, label) {
  const diff = Math.abs(actual - expected);
  const limit = Math.max(1e-7, Math.abs(expected) * 1e-9);
  if (!(diff <= limit)) {
    throw new Error(`${label}: got ${actual}, expected ${expected}, diff ${diff}, limit ${limit}`);
  }
}

function excelSerial(date) {
  const epoch = Date.UTC(1899, 11, 30);
  const utc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((utc - epoch) / 86400000);
}

function expectColumn(column, expected, label) {
  if (expected.status) {
    assert(column.status === expected.status, `${label} status: got ${column.status}, expected ${expected.status}`);
    return;
  }
  assert(column.status === "ok", `${label} status: got ${column.status}`);
  assertClose(column.payments, expected.payments, `${label} payments`);
  assertClose(column.years, expected.years, `${label} years`);
  assert(
    column.yearsMonths.years === expected.ym[0] && column.yearsMonths.months === expected.ym[1],
    `${label} years/months: got ${column.yearsMonths.years} yrs ${column.yearsMonths.months} mths, expected ${expected.ym[0]} yrs ${expected.ym[1]} mths`,
  );
  assert(
    excelSerial(column.payoffDate) === expected.serial,
    `${label} payoff serial: got ${excelSerial(column.payoffDate)} (${column.payoffDate.toDateString()}), expected ${expected.serial}`,
  );
  assertClose(column.interest, expected.interest, `${label} interest`);
}

function check(name, input, expected) {
  const before = today.getTime();
  const result = calculateSchedule({ ...input, today });
  assert(today.getTime() === before, `${name} mutated today`);
  if (expected.status) {
    assert(result.status === expected.status, `${name} status: got ${result.status}`);
    return;
  }
  assert(result.status === "calculated", `${name} status: got ${result.status}`);
  if (expected.periods != null) assert(result.periodsPerYear === expected.periods, `${name} periods`);
  if (expected.balanceUsed != null) assertClose(result.balanceUsed, expected.balanceUsed, `${name} balance used`);
  expectColumn(result.base, expected.base, `${name} base`);
  expectColumn(result.withExtra, expected.withExtra, `${name} with extra`);
  if (expected.timeSaved == null) {
    assert(result.timeSaved === null, `${name} time saved should be blank`);
    assert(result.interestSaved === null, `${name} interest saved should be blank`);
  } else {
    assert(
      result.timeSaved.years === expected.timeSaved[0] && result.timeSaved.months === expected.timeSaved[1],
      `${name} time saved: got ${result.timeSaved.years} yrs ${result.timeSaved.months} mths, expected ${expected.timeSaved[0]} yrs ${expected.timeSaved[1]} mths`,
    );
    assertClose(result.interestSaved, expected.interestSaved, `${name} interest saved`);
  }
}

assert(excelSerial(today) === 46372, "today serial should be the sheet's TODAY() on 16 Dec 2026");

const endOfJanuary = excelEdate(new Date(2027, 0, 31), 1);
assert(endOfJanuary.getFullYear() === 2027 && endOfJanuary.getMonth() === 1 && endOfJanuary.getDate() === 28, "EDATE month end");
const leap = excelEdate(new Date(2028, 0, 31), 1);
assert(leap.getFullYear() === 2028 && leap.getMonth() === 1 && leap.getDate() === 29, "EDATE leap day");

const sampleRate = 0.062 / 12;
const samplePayments = paymentsLeft(sampleRate, 3200, 500000);
assertClose(samplePayments, 319.51499310566993, "core n = -ln(1 - rB/P) / ln(1+r)");

check("monthly plain", {
  balance: 500000, annualRate: 0.062, repayment: 3200, frequency: "Monthly", offset: 0, extra: 0,
}, {
  periods: 12,
  balanceUsed: 500000,
  base: { payments: 319.51499310566993, years: 26.626249425472494, ym: [26, 8], serial: 56112, interest: 522447.97793814377 },
  withExtra: { payments: 319.51499310566993, years: 26.626249425472494, ym: [26, 8], serial: 56112, interest: 522447.97793814377 },
  timeSaved: [0, 0],
  interestSaved: 0,
});

check("offset and extra", {
  balance: 500000, annualRate: 0.062, repayment: 3200, frequency: "Monthly", offset: 20000, extra: 200,
}, {
  periods: 12,
  balanceUsed: 480000,
  base: { payments: 289.45258235716534, years: 24.12104852976378, ym: [24, 1], serial: 55169, interest: 446248.2635429291 },
  withExtra: { payments: 253.651154048526, years: 21.1375961707105, ym: [21, 2], serial: 54104, interest: 382413.92376498843 },
  timeSaved: [2, 12],
  interestSaved: 63834.33977794065,
});

check("weekly card", {
  balance: 8000, annualRate: 0.199, repayment: 250, frequency: "Weekly", offset: 0, extra: 20,
}, {
  periods: 52,
  base: { payments: 34.200922284126, years: 0.6577100439255, ym: [0, 8], serial: 46615, interest: 550.2305710314995 },
  withExtra: { payments: 31.508490779238095, years: 0.605932514985348, ym: [0, 7], serial: 46584, interest: 507.2925103942853 },
  timeSaved: [0, 1],
  interestSaved: 42.93806063721422,
});

check("fortnightly car", {
  balance: 18000, annualRate: 0.079, repayment: 320, frequency: "Fortnightly", offset: 0, extra: 0,
}, {
  periods: 26,
  base: { payments: 61.77973441762249, years: 2.376143631447019, ym: [2, 5], serial: 47254, interest: 1769.5150136391967 },
  withExtra: { payments: 61.77973441762249, years: 2.376143631447019, ym: [2, 5], serial: 47254, interest: 1769.5150136391967 },
  timeSaved: [0, 0],
  interestSaved: 0,
});

check("zero rate", {
  balance: 12000, annualRate: 0, repayment: 500, frequency: "Monthly", offset: 0, extra: 0,
}, {
  base: { payments: 24, years: 2, ym: [2, 0], serial: 47103, interest: 0 },
  withExtra: { payments: 24, years: 2, ym: [2, 0], serial: 47103, interest: 0 },
  timeSaved: [0, 0],
  interestSaved: 0,
});

check("zero rate with extra", {
  balance: 12000, annualRate: 0, repayment: 400, frequency: "Monthly", offset: 0, extra: 100,
}, {
  base: { payments: 30, years: 2.5, ym: [2, 6], serial: 47285, interest: 0 },
  withExtra: { payments: 24, years: 2, ym: [2, 0], serial: 47103, interest: 0 },
  timeSaved: [0, 6],
  interestSaved: 0,
});

check("repayment too low", {
  balance: 10000, annualRate: 0.2, repayment: 100, frequency: "Monthly", offset: 0, extra: 0,
}, {
  base: { status: "too-low" },
  withExtra: { status: "too-low" },
  timeSaved: null,
});

check("extra rescues a too-low repayment", {
  balance: 10000, annualRate: 0.2, repayment: 100, frequency: "Monthly", offset: 0, extra: 100,
}, {
  base: { status: "too-low" },
  withExtra: { payments: 108.39897985509529, years: 9.033248321257942, ym: [9, 0], serial: 49659, interest: 11679.795971019059 },
  timeSaved: null,
});

check("payment exactly equal to interest", {
  balance: 12000, annualRate: 0.12, repayment: 120, frequency: "Monthly", offset: 0, extra: 0,
}, {
  base: { status: "too-low" },
  withExtra: { status: "too-low" },
  timeSaved: null,
});

check("offset clears the balance", {
  balance: 50000, annualRate: 0.05, repayment: 1000, frequency: "Monthly", offset: 50000, extra: 0,
}, {
  balanceUsed: 0,
  base: { payments: 0, years: 0, ym: [0, 0], serial: 46372, interest: 0 },
  withExtra: { payments: 0, years: 0, ym: [0, 0], serial: 46372, interest: 0 },
  timeSaved: [0, 0],
  interestSaved: 0,
});

check("offset larger than the balance", {
  balance: 50000, annualRate: 0.05, repayment: 1000, frequency: "Monthly", offset: 80000, extra: 50,
}, {
  balanceUsed: 0,
  base: { payments: 0, years: 0, ym: [0, 0], serial: 46372, interest: 0 },
  withExtra: { payments: 0, years: 0, ym: [0, 0], serial: 46372, interest: 0 },
  timeSaved: [0, 0],
  interestSaved: 0,
});

check("blank balance", {
  balance: null, annualRate: 0.05, repayment: 1000, frequency: "Monthly", offset: 0, extra: 0,
}, { status: "incomplete" });

check("negative balance", {
  balance: -1, annualRate: 0.05, repayment: 1000, frequency: "Monthly", offset: 0, extra: 0,
}, { status: "invalid" });

check("just above interest", {
  balance: 240000, annualRate: 0.055, repayment: 1101, frequency: "Monthly", offset: 0, extra: 0,
}, {
  base: { payments: 1531.6391297006796, years: 127.63659414172331, ym: [127, 8], serial: 93001, interest: 1446334.6818004483 },
  withExtra: { payments: 1531.6391297006796, years: 127.63659414172331, ym: [127, 8], serial: 93001, interest: 1446334.6818004483 },
  timeSaved: [0, 0],
  interestSaved: 0,
});

check("personal loan", {
  balance: 7500, annualRate: 0.134, repayment: 280, frequency: "Monthly", offset: 0, extra: 40,
}, {
  base: { payments: 32.00425898401267, years: 2.667021582001056, ym: [2, 8], serial: 47346, interest: 1461.1925155235476 },
  withExtra: { payments: 27.324308697690675, years: 2.2770257248075563, ym: [2, 3], serial: 47193, interest: 1243.7787832610156 },
  timeSaved: [0, 5],
  interestSaved: 217.413732262532,
});

assert(annualRateFromPercentInput("6.2") === 0.062, "6.2%");
assert(annualRateFromPercentInput("6.20") === 0.062, "6.20%");
assert(annualRateFromPercentInput("19.9") === 0.199, "19.9%");
assert(annualRateFromPercentInput("19.9%") === 0.199, "19.9% with sign");
assert(annualRateFromPercentInput("0") === 0, "zero percent");
assert(annualRateFromPercentInput("") === null, "blank percent");
assert(excelRound(319.51499310566993, 0) === 320, "sheet display rounds payments half away from zero");

const card = createDebt("card", "credit");
card.balance = "8000";
card.rate = "19.9";
card.repayment = "250";
card.frequency = "Weekly";
card.offset = "99999";
card.extra = "20";
const fromFields = calculateSchedule(debtToCalcInput(card, today));
assert(fromFields.balanceUsed === 8000, "credit cards ignore offset");
expectColumn(fromFields.withExtra, {
  payments: 31.508490779238095, years: 0.605932514985348, ym: [0, 7], serial: 46584, interest: 507.2925103942853,
}, "typed credit card");

const home = createDebt("home", "home");
home.balance = "500000";
home.rate = "6.2";
home.repayment = "3200";
home.offset = "20000";
home.extra = "200";
const fromHome = calculateSchedule(debtToCalcInput(home, today));
assertClose(fromHome.balanceUsed, 480000, "home offset applied");
expectColumn(activeColumn(fromHome), {
  payments: 253.651154048526, years: 21.1375961707105, ym: [21, 2], serial: 54104, interest: 382413.92376498843,
}, "typed home loan");

const age = ageAtPayoff(34, activeColumn(fromHome).monthOffset);
assert(age.years === 55 && age.months === 2, `age at payoff: got ${age.years} years ${age.months} months`);

const state = createInitialState();
assert(state.currency === DEFAULT_CURRENCY_ID, "page starts on the default currency");
assert(currencyById(state.currency).symbol === "$", "default currency symbol is $");
const added = addDebt(state);
assert(state.currency === DEFAULT_CURRENCY_ID, "a new debt keeps the page currency");
assert(added.type === "credit", "second debt defaults to a credit card");
setDebtField(added, "type", "car");
assert(added.name === "", "a new debt stores no custom name");
assert(displayName(added) === "Car loan", "untouched name follows the type");
setDebtField(added, "name", "Daily driver");
setDebtField(added, "type", "personal");
assert(added.name === "Daily driver" && displayName(added) === "Daily driver", "a typed name stays put");
commitDebtName(added, "   ");
assert(added.name === "" && displayName(added) === "Personal loan", "a blank name returns to the type");
commitDebtName(added, "  Weekend car ");
assert(added.name === "Weekend car" && displayName(added) === "Weekend car", "a saved name is trimmed");
setDebtField(added, "type", "other");
assert(added.name === "Weekend car" && displayName(added) === "Weekend car", "a saved name does not follow the type");
commitDebtName(added, "Other");
setDebtField(added, "type", "home");
assert(added.name === "Other" && displayName(added) === "Other", "a custom name is kept when the type changes");

const homeSchedule = calculateSchedule(debtToCalcInput(home, today));
const low = createDebt("low", "credit");
low.name = "Store card";
low.balance = "10000";
low.rate = "20";
low.repayment = "100";
const lowSchedule = calculateSchedule(debtToCalcInput(low, today));
const summary = summarizeDebts([
  { name: "Home loan", column: activeColumn(homeSchedule) },
  { name: "Store card", column: activeColumn(lowSchedule) },
]);
assert(summary.payableCount === 1, "payable count");
assert(summary.excluded.length === 1 && summary.excluded[0].name === "Store card", "excluded debt");
assert(excelSerial(summary.payoffDate) === 54104, "headline uses the last payable debt");

const atPayoff = ageAtPayoff(34, summary.monthOffset);
assert(atPayoff.years === 55 && atPayoff.months === 2, "card age stays years and months");
assert(payoffAgeInYears(34, summary.monthOffset) === 55, "headline age is whole years");
const copy = headlineCopy(summary, { status: "ok", years: 34 });
assert(copy.isDate === true, "headline has a date");
assert(copy.kicker === "Estimate", "result label");
assert(copy.plain === "You’ll be debt-free at 55", `headline: ${copy.plain}`);
assert(copy.emphasis === "55", "age number is the emphasised part");
assert(copy.age === `${formatDate(summary.payoffDate)} • ${formatTimeUntil(summary.monthOffset)} from now`, `time line: ${copy.age}`);
assert(copy.note.includes("Store card"), "headline explains the exclusion");
const noAge = headlineCopy(summary, { status: "missing" });
const dateParts = formatDateParts(summary.payoffDate);
assert(noAge.kicker === "Estimated debt-free date", "no-age label");
assert(noAge.lead === dateParts.lead && noAge.emphasis === dateParts.emphasis, `no-age headline: ${noAge.lead}${noAge.emphasis}`);
assert(noAge.age === `${formatTimeUntil(summary.monthOffset)} from now`, "no-age time line");
const empty = headlineCopy({ payableCount: 0, excluded: [], invalid: 0 }, { status: "missing" });
assert(empty.prompt === true && empty.kicker === "" && empty.note === "Add your balance, interest rate, and repayment below to see yours.", "empty headline");

// The sheet still stores 2 years and 12 months. Only the words change.
assert(fromHome.timeSaved.years === 2 && fromHome.timeSaved.months === 12, "stored time saved stays 2 years, 12 months");
assert(formatDuration(fromHome.timeSaved) === "3 years", `carry display: ${formatDuration(fromHome.timeSaved)}`);
assert(formatDuration({ years: 2, months: 12 }) === "3 years", "2 years, 12 months");
assert(formatDuration({ years: 0, months: 12 }) === "1 year", "0 years, 12 months");
assert(formatDuration({ years: 3, months: 0 }) === "3 years", "drop zero months");
assert(formatDuration({ years: 0, months: 5 }) === "5 months", "drop zero years");
assert(formatDuration({ years: 1, months: 0 }) === "1 year", "singular year");
assert(formatDuration({ years: 0, months: 1 }) === "1 month", "singular month");
assert(formatDuration({ years: 1, months: 1 }) === "1 year, 1 month", "singular both");
assert(formatDuration({ years: 2, months: 5 }) === "2 years, 5 months", "plural both");
assert(formatDuration({ years: 0, months: 0 }) === "0 months", "empty duration");
assert(formatAge({ years: 2, months: 12 }) === "3 years", `age carry: ${formatAge({ years: 2, months: 12 })}`);
assert(formatAge({ years: 0, months: 5 }) === "5 months", "age drops zero years");
assert(formatAge({ years: 1, months: 0 }) === "1 year", "age singular year");
assert(formatAge({ years: 55, months: 2 }) === "55 years, 2 months", "age headline wording");
assert(formatAge({ years: 0, months: 0 }) === "under 1 year old", "newborn payoff age");
assert(formatAge(age) === "55 years, 2 months", `headline age phrase: ${formatAge(age)}`);

console.log("verify-math: spreadsheet cases, the 12-month carry, and the age headline matched.");
