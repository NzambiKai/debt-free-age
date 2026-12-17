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

console.log("verify-site: privacy, CSP, and local assets checked.");
