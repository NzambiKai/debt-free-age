/**
 * Payoff maths from the Home Loan Payoff Calculator spreadsheet.
 *
 * The sheet's green cells are:
 *   periods per year = 52 weekly, 26 fortnightly, otherwise 12
 *   balance used    = MAX(balance - offset, 0)
 *   payments left   = NPER(annualRate / periods, -payment, balanceUsed)
 *   which is n      = -ln(1 - rB/P) / ln(1+r), with r = annualRate / periods
 *   and when the rate is 0, n = balanceUsed / payment
 *   "Repayment too low" when payment <= balanceUsed * annualRate / periods
 *   years           = payments / periods
 *   years & months  = INT(years) and ROUND(MOD(years, 1) * 12, 0)
 *                     (the month count is allowed to come out as 12)
 *   payoff date     = EDATE(today, ROUND(years * 12, 0))
 *   interest        = payments * payment - balanceUsed
 *   time saved      = the years-and-months breakdown of (base years - extra years)
 *   interest saved  = base interest - extra interest
 * Time saved and interest saved are blank unless both columns are numbers.
 *
 * This module is pure: no DOM, no Intl, no network, no storage.
 */

export function excelRound(value, digits = 0) {
  if (!Number.isFinite(value)) return NaN;
  const factor = 10 ** digits;
  const shifted = value * factor;
  const sign = shifted < 0 ? -1 : 1;
  // Excel ROUND is half away from zero. Math.round is not, for negatives.
  return (sign * Math.round(Math.abs(shifted))) / factor;
}

/** Excel INT: towards negative infinity. */
export function excelInt(value) {
  return Math.floor(value);
}

/** Excel MOD: remainder after INT division, sign follows the divisor. */
export function excelMod(value, divisor) {
  return value - divisor * Math.floor(value / divisor);
}

export function periodsPerYear(frequency) {
  if (frequency === "Weekly") return 52;
  if (frequency === "Fortnightly") return 26;
  return 12;
}

/**
 * Excel NPER for a positive payment and a positive balance, fv = 0, type = 0.
 * n = -ln(1 - rB/P) / ln(1+r). A zero rate falls back to B/P.
 */
export function paymentsLeft(periodicRate, payment, balance) {
  if (periodicRate === 0) return balance / payment;
  const uncovered = 1 - (periodicRate * balance) / payment;
  return -Math.log(uncovered) / Math.log(1 + periodicRate);
}

export function yearsAndMonths(years) {
  return {
    years: excelInt(years),
    months: excelRound(excelMod(years, 1) * 12, 0),
  };
}

/** Excel EDATE. The day is clamped to the last day of the target month. */
export function excelEdate(start, months) {
  const whole = excelRound(months, 0);
  const absolute = start.getFullYear() * 12 + start.getMonth() + whole;
  const targetYear = Math.floor(absolute / 12);
  const targetMonth = absolute - targetYear * 12;
  const day = start.getDate();
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(day, lastDay));
}

export function ageAtPayoff(ageYears, monthOffset) {
  if (!Number.isFinite(ageYears) || ageYears < 0 || !Number.isFinite(monthOffset)) {
    return null;
  }
  const total = excelRound(ageYears * 12, 0) + monthOffset;
  const years = Math.floor(total / 12);
  const months = total - years * 12;
  return { years, months, totalMonths: total };
}

function emptyColumn(status) {
  return {
    status,
    payments: null,
    years: null,
    yearsMonths: null,
    monthOffset: null,
    payoffDate: null,
    interest: null,
  };
}

function column(balanceUsed, annualRate, periods, payment, today) {
  if (balanceUsed === 0) {
    return {
      status: "ok",
      payments: 0,
      years: 0,
      yearsMonths: { years: 0, months: 0 },
      monthOffset: 0,
      payoffDate: excelEdate(today, 0),
      interest: 0,
    };
  }

  const interestDue = (balanceUsed * annualRate) / periods;
  if (payment <= interestDue) return emptyColumn("too-low");

  const payments = paymentsLeft(annualRate / periods, payment, balanceUsed);
  if (!Number.isFinite(payments) || payments < 0) return emptyColumn("too-low");

  const years = payments / periods;
  const monthOffset = excelRound(years * 12, 0);
  return {
    status: "ok",
    payments,
    years,
    yearsMonths: yearsAndMonths(years),
    monthOffset,
    payoffDate: excelEdate(today, monthOffset),
    interest: payments * payment - balanceUsed,
  };
}

function isBlank(value) {
  return value === null || value === undefined;
}

function isUsableNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * @param {object} input
 * @param {number|null} input.balance
 * @param {number|null} input.annualRate Decimal rate, so 6.2% is 0.062.
 * @param {number|null} input.repayment
 * @param {string} input.frequency Weekly, Fortnightly, or Monthly.
 * @param {number|null} input.offset
 * @param {number|null} input.extra
 * @param {Date} input.today
 */
export function calculateSchedule(input) {
  const today = input.today;
  const periods = periodsPerYear(input.frequency);
  const balance = input.balance;
  const annualRate = input.annualRate;
  const repayment = input.repayment;
  const offset = input.offset;
  const extra = input.extra;

  if (isBlank(balance) || isBlank(annualRate) || isBlank(repayment)) {
    return {
      status: "incomplete",
      periodsPerYear: periods,
      balanceUsed: null,
      base: emptyColumn("incomplete"),
      withExtra: emptyColumn("incomplete"),
      timeSaved: null,
      interestSaved: null,
    };
  }

  if (![balance, annualRate, repayment, offset, extra].every(isUsableNumber)) {
    return {
      status: "invalid",
      periodsPerYear: periods,
      balanceUsed: null,
      base: emptyColumn("invalid"),
      withExtra: emptyColumn("invalid"),
      timeSaved: null,
      interestSaved: null,
    };
  }

  const balanceUsed = Math.max(balance - offset, 0);
  const base = column(balanceUsed, annualRate, periods, repayment, today);
  const withExtra = column(balanceUsed, annualRate, periods, repayment + extra, today);

  let timeSaved = null;
  let interestSaved = null;
  if (base.status === "ok" && withExtra.status === "ok") {
    timeSaved = yearsAndMonths(base.years - withExtra.years);
    interestSaved = base.interest - withExtra.interest;
  }

  return {
    status: "calculated",
    periodsPerYear: periods,
    balanceUsed,
    base,
    withExtra,
    timeSaved,
    interestSaved,
  };
}

/** The schedule the person is actually on: regular repayment plus any extra. */
export function activeColumn(schedule) {
  if (schedule.status !== "calculated") return emptyColumn(schedule.status);
  return schedule.withExtra;
}

/**
 * The debt-free date is the latest payoff among debts that have one.
 * Debts whose repayment does not cover the interest are excluded.
 */
export function summarizeDebts(items) {
  const payable = [];
  const excluded = [];
  let incomplete = 0;
  let invalid = 0;

  for (const item of items) {
    const status = item.column ? item.column.status : "incomplete";
    if (status === "ok") payable.push(item);
    else if (status === "too-low") excluded.push(item);
    else if (status === "invalid") invalid += 1;
    else incomplete += 1;
  }

  let payoffDate = null;
  let monthOffset = null;
  let names = [];
  if (payable.length > 0) {
    let maxTime = -Infinity;
    for (const item of payable) {
      const time = item.column.payoffDate.getTime();
      if (time > maxTime) maxTime = time;
    }
    const last = payable.filter((item) => item.column.payoffDate.getTime() === maxTime);
    payoffDate = last[0].column.payoffDate;
    monthOffset = last[0].column.monthOffset;
    names = last.map((item) => item.name);
  }

  return {
    payoffDate,
    monthOffset,
    names,
    excluded,
    payableCount: payable.length,
    incomplete,
    invalid,
  };
}
