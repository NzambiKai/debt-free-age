# Debt Free Age

A private calculator for people anywhere. Enter what you owe, the interest rate, and what you pay. It shows how many repayments are left, how long that is in years and months, the estimated payoff date, and how old you will be when the last debt is gone.

Each debt is calculated on its own. Paying one off does not reduce the next one.

## Privacy

Everything runs in the browser.

- No analytics, cookies, `localStorage`, or `sessionStorage`.
- No network requests, and no inputs placed in the address bar.
- No form that submits.
- No third-party or CDN scripts, styles, or fonts. Bootstrap 5.3.9 CSS is stored in this repository. Text uses the device’s own fonts.
- A Content-Security-Policy meta tag sets `default-src 'self'` and `connect-src 'none'`, and blocks forms, frames, workers, and objects. `frame-ancestors` is not in that tag: browsers ignore it in a meta policy and log an error, and GitHub Pages does not set it as a header.

The same promise is written on the page. Close the tab and the numbers are gone.

## Run it locally

From this folder, start any static file server:

```sh
python3 -m http.server 8765
```

Open `http://localhost:8765`.

Opening `index.html` directly (`file://`) often blocks ES modules, so use a server. Nothing needs to be installed and there is no build step.

## How the maths works

The source of truth is `reference/Home-Loan-Payoff-Calculator.xlsx`, sheet **Payoff Calculator**. The page uses those formulas.

Inputs are the balance owing, the yearly interest rate, the repayment each payment, how often you pay (weekly, fortnightly, or monthly), an optional offset balance, and an optional extra repayment.

Derived values:

- Payments per year: weekly 52, fortnightly 26, otherwise 12.
- Balance used: `max(balance − offset, 0)`. The offset is a fixed amount.
- Period rate: `r = annual rate / payments per year`. The rate is a decimal, so 6.2% is `0.062`.
- Repayments left: `n = −ln(1 − rB/P) / ln(1+r)`, where `B` is the balance used and `P` is the payment. This is Excel `NPER(r, −P, B)` with a future value of 0. When the rate is 0, `n = B / P`.
- If `P` is less than or equal to the interest due that period (`B × annual rate / payments per year`), the sheet returns “Repayment too low”. The page shows a warning instead of a date and leaves that debt out of the debt-free age.
- Years left: `n / payments per year`.
- Years and months: `INT(years)` and `ROUND(MOD(years, 1) × 12, 0)`, using Excel’s rounding. That month count can be 12. The calculation keeps it. The page, when it writes the duration, carries 12 months into the next year and leaves out a zero years or months part.
- Payoff date: `EDATE(today, ROUND(years × 12, 0))`. The day is clamped to the end of the month, as Excel does.
- Interest still to pay: `n × payment − balance used`.
- With an extra repayment, `P` is the regular repayment plus the extra. Time saved and interest saved are the difference between the two columns, and they are left blank unless both columns are numbers.

An offset is only offered on a home loan. Other debts still take an extra repayment. Debts are not rolled into each other.

Age is counted forward from the age you type, as if today were your birthday, using the same month offset as the payoff date.

The spreadsheet’s cells round repayments to a whole number and interest to a whole currency unit for display. The date is based on the exact count. This page shows the exact repayment count (up to two decimal places) and money to two decimal places, so those figures stay consistent with the date. Numbers and dates are formatted with `Intl` for the browser’s language. A currency symbol, if you pick one, is only a label.

## Check the maths

```sh
node checks/verify-math.mjs
node checks/verify-site.mjs
```

`checks/verify-math.mjs` locks sample inputs to results taken from the spreadsheet itself: balance, rate, repayment, frequency, offset, extra, both columns, the case whose stored time saved is 2 years and 12 months, a repayment that does not cover the interest, a zero rate, and an offset that clears the balance. The formatter check then shows that stored 12 months as 3 years. Payoff dates are compared as Excel serials with today fixed at 16 December 2026, which is the day those serials were read (Excel serial 46372).

Those expected values were produced by loading `reference/Home-Loan-Payoff-Calculator.xlsx` in the Python `formulas` library and evaluating the sheet’s formulas (`NPER`, `EDATE`, `ROUND`, `INT`, `MOD`, `MAX`). The check does not need Python when you run it. `checks/verify-site.mjs` checks the privacy rules: the CSP, local assets only, and no storage or network calls in the page source.

## GitHub Pages

The site is published from `main` to <https://nzambikai.github.io/debt-free-age/>.

1. In the repository, open **Settings → Pages → Build and deployment**.
2. Set **Source** to **GitHub Actions**.
3. Merging to `main` runs `.github/workflows/pages.yml`, which publishes `index.html`, `favicon.svg`, `css/`, and `js/`.

Asset URLs are relative, so the site works in the `/debt-free-age/` project path. The first deployment needs the Pages source set to GitHub Actions once. After that, pushes to `main` deploy on their own.

## Layout

```
index.html                 page, privacy text, and CSP
favicon.svg
css/app.css                layout, on top of Bootstrap
css/bootstrap.min.css      Bootstrap 5.3.9, vendored
js/calc.js                 pure payoff maths
js/state.js                debts, parsing, in-memory state
js/format.js               Intl number, date, and age text
js/render.js               DOM
js/main.js                 events and live recalculation
checks/verify-math.mjs
checks/verify-site.mjs
reference/Home-Loan-Payoff-Calculator.xlsx
vendor/bootstrap/LICENSE
.github/workflows/pages.yml
.github/workflows/check.yml
```

## License

The site is MIT. See `LICENSE`.

Bootstrap is MIT, copyright 2011–2026 The Bootstrap Authors. See `vendor/bootstrap/LICENSE`.
