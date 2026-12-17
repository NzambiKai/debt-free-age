/**
 * Static privacy and packaging checks. The page must not be able to
 * phone home, store numbers, or load a third party.
 */

import { readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const html = readFileSync("index.html", "utf8");
const appCss = readFileSync("css/app.css", "utf8");
const bootstrap = readFileSync("css/bootstrap.min.css", "utf8");
const js = ["calc.js", "state.js", "format.js", "render.js", "main.js"]
  .map((name) => ({ name, text: readFileSync(`js/${name}`, "utf8") }));

assert(html.includes('http-equiv="Content-Security-Policy"'), "CSP meta tag missing");
assert(html.includes("default-src 'self'"), "CSP default-src");
assert(html.includes("connect-src 'none'"), "CSP connect-src");
assert(html.includes("script-src 'self'"), "CSP script-src");
assert(html.includes("style-src 'self'"), "CSP style-src");
assert(html.includes("form-action 'none'"), "CSP form-action");
assert(!html.includes("frame-ancestors"), "frame-ancestors in a meta policy is ignored and logs a console error");
assert(html.includes("object-src 'none'"), "CSP object-src");
assert(html.includes("base-uri 'none'"), "CSP base-uri");
assert(!/<form[\s>]/i.test(html), "page must not contain a form");
assert(!/<script(?![^>]*\bsrc=)/i.test(html), "no inline scripts");
assert(!/\sstyle\s*=/.test(html), "no inline styles");
assert(html.includes('src="js/main.js"'), "module entry is relative");
assert(html.includes('href="css/bootstrap.min.css"'), "bootstrap css is local");
assert(html.includes('href="css/app.css"'), "app css is local");
assert(html.includes('href="favicon.svg"'), "favicon is local");
assert(/Privacy/i.test(html) && /not financial advice/i.test(html), "privacy and disclaimer are in the page");
assert(html.includes("site-footer"), "privacy and disclaimer live in the footer");
assert(!html.includes("How the numbers work"), "maths explainer is not on the page");
assert(!html.includes("Each debt is worked out"), "duplicate debt intro is gone");
assert(!html.includes("privacy-line"), "header privacy line is gone");
assert(!html.includes("About you"), "about-you heading is gone");

const source = [html, appCss, ...js.map((file) => file.text)].join("\n");
const banned = [
  "localStorage",
  "sessionStorage",
  "document.cookie",
  "indexedDB",
  "XMLHttpRequest",
  "WebSocket",
  "sendBeacon",
  "serviceWorker",
  "fetch(",
  "navigator.sendBeacon",
];
for (const token of banned) {
  assert(!source.includes(token), `found ${token}`);
}
const pageUrls = source.match(/https?:\/\/[^"'\s)]+/g) ?? [];
assert(
  pageUrls.every((url) => url === "http://www.w3.org/2000/svg"),
  "html, app css, or js references an external URL",
);
assert(source.includes("Edit name"), "name edit control has an accessible name");
assert(source.includes("aria-expanded"), "extra repayment toggle exposes expanded state");
assert(source.includes("+ Add extra repayment"), "extra repayment starts behind a toggle");
assert(appCss.includes('url("../fonts/fraunces-latin-400-normal.woff2")'), "Fraunces regular is a local file");
assert(appCss.includes('url("../fonts/fraunces-latin-700-normal.woff2")'), "Fraunces bold is a local file");
assert(readFileSync("fonts/fraunces-latin-400-normal.woff2").length > 1000, "Fraunces regular is bundled");
assert(readFileSync("fonts/fraunces-latin-700-normal.woff2").length > 1000, "Fraunces bold is bundled");
assert(readFileSync(".github/workflows/pages.yml", "utf8").includes("fonts/*.woff2"), "Pages deploy includes the fonts");

for (const file of js) {
  assert(!/from\s+["']https?:/.test(file.text), `${file.name} imports a remote module`);
  assert(!file.text.includes("innerHTML"), `${file.name} must not assign innerHTML`);
  assert(!file.text.includes("insertAdjacentHTML"), `${file.name} must not parse HTML text`);
}

assert(bootstrap.includes("Bootstrap v5.3.9"), "vendored Bootstrap is 5.3.9");
assert(bootstrap.includes("Copyright 2011-2026 The Bootstrap Authors"), "Bootstrap copyright kept");
assert(!bootstrap.includes("sourceMappingURL"), "bootstrap source map would be requested");
assert(!/@import/.test(bootstrap), "bootstrap must not import remote css");
assert(!/url\(\s*["']?https?:/i.test(bootstrap), "bootstrap must not load a remote url");

const favicon = readFileSync("favicon.svg", "utf8");
const faviconUrls = favicon.match(/https?:\/\/[^"'\s]+/g) ?? [];
assert(
  faviconUrls.every((url) => url === "http://www.w3.org/2000/svg"),
  "favicon is self contained",
);

await verifyDebtNames();

console.log("verify-site: privacy, CSP, local assets, and debt names checked.");

function fire(target, type, extra = {}) {
  target.dispatchEvent({ type, bubbles: true, ...extra });
}

function wire(root, state, handlers) {
  root.addEventListener("namecommit", (event) => {
    const card = event.target.closest("[data-id]");
    const debt = state.debts.find((item) => item.id === card.dataset.id);
    handlers.commitDebtName(debt, event.detail);
    handlers.syncCardChrome(card, debt);
  });
  root.addEventListener("change", (event) => {
    const field = event.target.dataset?.field;
    if (!field) return;
    const card = event.target.closest("[data-id]");
    const debt = state.debts.find((item) => item.id === card.dataset.id);
    handlers.setDebtField(debt, field, event.target.value);
    handlers.syncCardChrome(card, debt);
  });
}

async function verifyDebtNames() {
  const { installDom } = await import("./dom-shim.mjs");
  installDom();
  const { createCard, syncCardChrome } = await import("../js/render.js");
  const { createInitialState, commitDebtName, setDebtField, displayName } = await import("../js/state.js");

  const state = createInitialState();
  const debt = state.debts[0];
  assert(debt.type === "home" && debt.name === "", "a new card stores no custom name");
  assert(displayName(debt) === "Home loan", "an unset name displays the type");

  const root = document.createElement("div");
  const card = createCard(debt);
  root.append(card);
  wire(root, state, { commitDebtName, setDebtField, syncCardChrome });

  const title = () => card.querySelector(".debt-title");
  const panel = () => card.querySelector(".identity-edit");
  const nameInput = () => card.querySelector(".name-input");
  const typeSelect = () => card.querySelector("[data-field=type]");
  const offset = () => card.querySelector("[data-offset-wrap]");
  const edit = () => card.querySelector(".name-edit");
  const outside = document.createElement("button");
  root.append(outside);

  assert(title().textContent === "Home loan", "the card shows the type label");
  assert(panel().hidden === true, "name and type start hidden");
  assert(typeSelect().closest(".identity-edit") === panel(), "the type pull-down sits with the name");
  assert(offset().hidden === false, "a home loan offers an offset");
  const nameLabel = card.querySelector(`label[for="${nameInput().id}"]`);
  assert(nameLabel?.textContent === "Name", "the name field has a visible label");
  assert(edit().getAttribute("aria-label").includes("Edit name"), "the pencil has an accessible name");

  fire(edit(), "click");
  assert(panel().hidden === false, "the pencil reveals the name and the type");
  assert(edit().getAttribute("aria-expanded") === "true", "the pencil reports that editing is open");
  assert(nameInput().value === "", "the name field is empty when no custom name is set");
  assert(typeSelect().value === "home", "the type pull-down shows the current type");
  assert(
    typeSelect().childNodes.filter((node) => node.tagName === "OPTION").map((node) => node.textContent).join("|")
      === "Home loan|Credit card|Car loan|Personal loan|Other",
    "type choices stay the fixed labels",
  );

  fire(typeSelect(), "pointerdown");
  assert(panel().hidden === false, "using the type pull-down keeps editing open");

  typeSelect().focus();
  fire(nameInput(), "focusout");
  await Promise.resolve();
  assert(panel().hidden === false, "moving from the name to the type does not finish editing");

  nameInput().value = "Beach <house>";
  fire(nameInput(), "keydown", { key: "Enter" });
  assert(panel().hidden === true, "enter hides the name and the type");
  assert(edit().getAttribute("aria-expanded") === "false", "the pencil reports that editing is closed");
  assert(debt.name === "Beach <house>" && title().textContent === "Beach <house>", "the custom name is shown as text");
  assert(card.querySelector("img, script") == null, "a name with markup is not turned into elements");
  assert(offset().hidden === false, "a renamed home loan still has an offset");
  assert(
    card.querySelector("[data-action=remove]").getAttribute("aria-label") === "Remove Beach <house>",
    "the remove button uses the custom name",
  );

  fire(card.querySelector(".extras-toggle"), "click");
  assert(card.querySelector(".extras").hidden === false, "extra repayment can be opened");
  assert(
    offset().hidden === false && card.querySelector("[data-field=offset]"),
    "the offset field is shown for a renamed home loan",
  );

  fire(edit(), "click");
  assert(nameInput().value === "Beach <house>", "editing shows the custom name");
  typeSelect().value = "credit";
  fire(typeSelect(), "change");
  assert(debt.type === "credit" && debt.name === "Beach <house>", "changing the type keeps the custom name");
  assert(title().textContent === "Beach <house>", "the title keeps the custom name");
  assert(offset().hidden === true, "offset follows the type");
  assert(panel().hidden === false, "changing the type leaves the editor open");

  nameInput().value = "   ";
  fire(nameInput(), "keydown", { key: "Enter" });
  assert(debt.name === "" && title().textContent === "Credit card", "clearing the name falls back to the type");
  assert(panel().hidden === true, "clearing hides the name and the type");

  fire(edit(), "click");
  nameInput().value = "Nope";
  fire(nameInput(), "keydown", { key: "Escape" });
  assert(debt.name === "" && title().textContent === "Credit card", "escape discards the draft name");
  assert(panel().hidden === true, "escape hides the name and the type");

  fire(edit(), "click");
  typeSelect().value = "car";
  fire(typeSelect(), "change");
  assert(debt.name === "" && title().textContent === "Car loan", "an unset name follows the type");
  assert(nameInput().placeholder === "Car loan", "the placeholder shows the fallback label");
  outside.focus();
  fire(typeSelect(), "focusout");
  await Promise.resolve();
  assert(panel().hidden === true && debt.name === "", "leaving the editor hides it without inventing a name");

  fire(edit(), "click");
  nameInput().value = "Car loan";
  fire(edit(), "click");
  assert(debt.name === "Car loan" && panel().hidden === true, "pressing the pencil again saves and hides the fields");

  fire(edit(), "click");
  typeSelect().value = "personal";
  fire(typeSelect(), "change");
  assert(debt.name === "Car loan" && displayName(debt) === "Car loan", "a name that matched the old type is kept");
  assert(offset().hidden === true, "a personal loan still has no offset");
  fire(outside, "pointerdown");
  assert(panel().hidden === true && debt.name === "Car loan", "a press outside finishes editing and keeps the name");
}
