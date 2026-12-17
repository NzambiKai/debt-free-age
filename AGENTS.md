# Agent rules

Debt Free Age is a static site. There is no build step, no framework, and no runtime dependency.

## Maths

- Keep payoff maths in `js/calc.js`. That file must stay pure: no DOM, no `Intl`, no `window`, no network, no storage.
- The formulas are the ones in `reference/Home-Loan-Payoff-Calculator.xlsx`. Read the README before changing them.
- `n = -ln(1 - rB/P) / ln(1+r)` with `r = annual rate / periods per year`, and `B` reduced by the offset. A zero rate uses `B / P`.
- Match the sheet’s edge cases: payment at or below the period’s interest is “too low”, an offset that covers the balance is paid off today, and the stored years-and-months can be 12 months. Display carries 12 months into the next year in `js/format.js`, not in `js/calc.js`.
- After any maths or input-parsing change, run `node checks/verify-math.mjs`.

## Page

- UI state lives in `js/state.js`. Rendering lives in `js/render.js`. Formatting lives in `js/format.js`. Wiring lives in `js/main.js`.
- Plain ES modules only. Do not add a bundler, a framework, or an `npm` dependency.
- Use relative URLs so GitHub Pages can serve the site from `/debt-free-age/`.
- Do not put what someone types into the URL, `localStorage`, `sessionStorage`, cookies, or a request.

## Privacy

- No analytics, no cookies, no storage, no form submissions, no network calls from the page.
- No CDN, third-party script, remote font, or remote stylesheet. The system font stack is intentional.
- Bootstrap 5.3.9 CSS is vendored at `css/bootstrap.min.css`. Do not add Bootstrap’s JavaScript unless a control cannot be done with ordinary HTML. Keep the license header and `vendor/bootstrap/LICENSE`.
- Do not reintroduce a source-map comment. A browser would request the map.
- Keep the Content-Security-Policy meta tag strict. No inline scripts and no inline styles.
- Run `node checks/verify-site.mjs` after changing the page.

## Publishing

- `main` is what GitHub Pages deploys. Open a pull request. Do not merge unless the maintainer asked.
- The public site is `https://nzambikai.github.io/debt-free-age/`.
