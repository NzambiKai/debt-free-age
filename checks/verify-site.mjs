/**
 * Privacy, packaging, and debt-name checks. The page must not be able to
 * phone home, store numbers, or load a third party. A renamed card keeps its
 * type, and a blank name falls back to that type’s label.
 */

import { readFileSync } from "node:fs";
import { createCard, syncCardChrome } from "../js/render.js";
import { commitDebtName, createDebt, setDebtField } from "../js/state.js";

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
assert(source.includes('field("Name"'), "name field has a visible label");
assert(!js.some((file) => file.text.includes("innerHTML")), "page scripts do not build markup with innerHTML");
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

installDom();
await checkDebtNames();

console.log("verify-site: privacy, CSP, local assets, and debt names checked.");

async function checkDebtNames() {
  const debt = createDebt("d1", "home");
  const card = createCard(debt);
  card.addEventListener("namecommit", (event) => {
    commitDebtName(debt, event.detail);
    syncCardChrome(card, debt);
  });
  card.addEventListener("change", (event) => {
    const field = event.target?.dataset?.field;
    if (!field) return;
    setDebtField(debt, field, event.target.value);
    syncCardChrome(card, debt);
  });

  const title = () => card.querySelector(".debt-title");
  const offset = () => card.querySelector("[data-offset-wrap]");
  const editor = () => card.querySelector(".name-editor");
  const nameInput = () => card.querySelector(".name-input");
  const typeSelect = () => editor().querySelector("[data-field=type]");
  const labelText = (id) => {
    const label = [...card.querySelectorAll("label")].find((item) => item.getAttribute("for") === id);
    return label ? label.textContent : "";
  };

  assert(title().textContent === "Home loan", "a new card shows the type label");
  assert(debt.name === "", "a new card has no custom name");
  assert(editor().hidden === true, "name and type stay behind the edit control");
  assert(card.querySelector(".debt-fields").querySelector("[data-field=type]") == null, "type is not a second control in the form");
  assert(offset().hidden === false, "a home loan includes the offset field");
  assert(labelText("d1-name") === "Name", "name input has a label");
  assert(labelText("d1-type") === "Type", "type input has a label");

  card.querySelector(".name-edit").click();
  assert(editor().hidden === false, "edit reveals the name and type");
  assert(card.querySelector(".name-view").hidden === true, "the title steps aside while editing");
  assert(nameInput().value === "", "the name field starts empty when there is no custom name");
  assert(nameInput().placeholder === "Home loan", "the placeholder is the type label");
  assert(typeSelect().value === "home", "the type control shows the current type");
  assert(nameInput().id === "d1-name" && labelText("d1-name") === "Name", "the revealed name field keeps its label");

  const custom = "Beach <house> & \"bay\"";
  nameInput().value = `  ${custom}  `;
  press(nameInput(), "Enter");
  assert(debt.name === custom, "a saved name is trimmed and stored apart from the type");
  assert(title().textContent === custom, "the card shows the custom name as text");
  assert(title().childNodes.every((node) => node.nodeType === 3), "the custom name is not parsed as HTML");
  assert(card.querySelector("[data-action=remove]").getAttribute("aria-label") === `Remove ${custom}`, "the remove control uses the custom name");
  assert(editor().hidden === true, "saving closes the editor");
  assert(offset().hidden === false, "a renamed home loan still shows offset");
  card.querySelector(".extras-toggle").click();
  assert(card.querySelector(".extras").hidden === false, "extras open");
  assert(offset().hidden === false, "offset stays available once extras are open");
  assert(offset().querySelector("[data-field=offset]"), "the offset input is on the renamed home loan");

  card.querySelector(".name-edit").click();
  nameInput().value = "   ";
  press(nameInput(), "Enter");
  assert(debt.name === "", "clearing the name removes the custom name");
  assert(title().textContent === "Home loan", "a blank name falls back to the type label");
  assert(offset().hidden === false, "fallback keeps the home loan offset");

  card.querySelector(".name-edit").click();
  nameInput().value = "Home loan";
  typeSelect().value = "credit";
  typeSelect().dispatchEvent(new Event("change", { bubbles: true }));
  assert(debt.type === "credit", "the type control changes the type");
  assert(nameInput().value === "Home loan", "editing the type does not clear the name field");
  assert(nameInput().placeholder === "Credit card", "the placeholder follows the new type");
  assert(offset().hidden === true, "a credit card hides offset");
  press(nameInput(), "Enter");
  assert(debt.name === "Home loan" && title().textContent === "Home loan", "a custom name survives a type change");
  assert(offset().hidden === true, "the new type still hides offset after the rename");

  card.querySelector(".name-edit").click();
  nameInput().value = "Nope";
  press(nameInput(), "Escape");
  assert(debt.name === "Home loan" && title().textContent === "Home loan", "escape cancels an unsaved name");
  assert(editor().hidden === true, "escape closes the editor");

  card.querySelector(".name-edit").click();
  nameInput().value = "Still editing";
  const inside = new Event("focusout", { bubbles: true });
  Object.defineProperty(inside, "relatedTarget", { value: typeSelect() });
  nameInput().dispatchEvent(inside);
  assert(editor().hidden === false && debt.name === "Home loan", "moving to the type control keeps the editor open");

  document.activeElement = card.querySelector("[data-field=balance]");
  const outside = new Event("focusout", { bubbles: true });
  nameInput().dispatchEvent(outside);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert(debt.name === "Still editing" && title().textContent === "Still editing", "leaving the editor saves the name");
  assert(editor().hidden === true, "leaving the editor closes it");
  typeSelect().value = "home";
  card.querySelector(".name-edit").click();
  typeSelect().dispatchEvent(new Event("change", { bubbles: true }));
  press(nameInput(), "Enter");
  assert(debt.type === "home" && debt.name === "Still editing", "changing back to a home loan keeps the custom name");
  assert(title().textContent === "Still editing", "the custom name stays on the card");
  assert(offset().hidden === false, "a renamed card shows offset again when it is a home loan");
}

function press(node, key) {
  const event = new Event("keydown", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "key", { value: key });
  node.dispatchEvent(event);
}

function installDom() {
  class TextNode {
    constructor(data) {
      this.nodeType = 3;
      this.data = String(data);
      this.parentElement = null;
    }
    get textContent() { return this.data; }
  }

  class Element {
    constructor(tag) {
      this.nodeType = 1;
      this.tagName = String(tag).toLowerCase();
      this.childNodes = [];
      this.parentElement = null;
      this.attrs = new Map();
      this._value = "";
      this.placeholder = "";
      this._listeners = new Map();
    }
    get id() { return this.getAttribute("id") ?? ""; }
    get className() { return this.attrs.get("class") ?? ""; }
    set className(value) { this.attrs.set("class", String(value)); }
    get hidden() { return this.attrs.has("hidden"); }
    set hidden(value) {
      if (value) this.attrs.set("hidden", "");
      else this.attrs.delete("hidden");
    }
    get textContent() {
      return this.childNodes.map((child) => child.textContent).join("");
    }
    set textContent(value) {
      this.childNodes = [];
      if (value != null && value !== "") this.append(new TextNode(value));
    }
    get value() {
      if (this.tagName === "select") {
        const options = this.childNodes.filter((child) => child.tagName === "option");
        const selected = options.find((option) => option.selected) ?? options[0];
        return selected ? selected.value : "";
      }
      if (this.tagName === "option") return this.getAttribute("value") ?? this.textContent;
      return this._value;
    }
    set value(value) {
      if (this.tagName === "select") {
        const next = String(value);
        for (const child of this.childNodes) {
          if (child.tagName === "option") child.selected = child.value === next;
        }
        return;
      }
      this._value = String(value);
    }
    get dataset() {
      const host = this;
      return new Proxy({}, {
        get(_target, prop) {
          if (typeof prop !== "string") return undefined;
          const attr = `data-${prop.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
          const value = host.getAttribute(attr);
          return value == null ? undefined : value;
        },
        set(_target, prop, value) {
          const attr = `data-${String(prop).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
          host.setAttribute(attr, value);
          return true;
        },
      });
    }
    setAttribute(name, value) { this.attrs.set(name, String(value)); }
    getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
    removeAttribute(name) { this.attrs.delete(name); }
    append(...nodes) {
      for (const node of nodes) {
        if (node == null) continue;
        node.parentElement = this;
        this.childNodes.push(node);
      }
    }
    set selected(value) { this._selected = Boolean(value); }
    get selected() { return Boolean(this._selected); }
    matches(selector) {
      return selector.split(",").some((part) => this.matchesSimple(part.trim()));
    }
    matchesSimple(selector) {
      let rest = selector;
      let tag = "";
      if (/^[a-zA-Z]/.test(rest)) {
        tag = rest.match(/^[a-zA-Z0-9-]+/)[0];
        rest = rest.slice(tag.length);
      }
      const classes = [];
      const attrs = [];
      while (rest.length > 0) {
        if (rest[0] === ".") {
          const match = rest.match(/^\.([a-zA-Z0-9_-]+)/);
          if (!match) return false;
          classes.push(match[1]);
          rest = rest.slice(match[0].length);
        } else if (rest[0] === "#") {
          const match = rest.match(/^#([a-zA-Z0-9_-]+)/);
          if (!match || this.id !== match[1]) return false;
          rest = rest.slice(match[0].length);
        } else if (rest[0] === "[") {
          const match = rest.match(/^\[([^\]]+)\]/);
          if (!match) return false;
          attrs.push(match[1]);
          rest = rest.slice(match[0].length);
        } else {
          return false;
        }
      }
      if (tag && this.tagName !== tag.toLowerCase()) return false;
      const own = this.className.split(/\s+/).filter(Boolean);
      if (classes.some((name) => !own.includes(name))) return false;
      for (const attr of attrs) {
        const eq = attr.indexOf("=");
        if (eq === -1) {
          if (!this.attrs.has(attr)) return false;
          continue;
        }
        const key = attr.slice(0, eq);
        let expected = attr.slice(eq + 1);
        if ((expected.startsWith('"') && expected.endsWith('"')) || (expected.startsWith("'") && expected.endsWith("'"))) {
          expected = expected.slice(1, -1);
        }
        if (this.getAttribute(key) !== expected) return false;
      }
      return true;
    }
    querySelectorAll(selector) {
      const found = [];
      const walk = (node) => {
        for (const child of node.childNodes) {
          if (child.nodeType !== 1) continue;
          if (child.matches(selector)) found.push(child);
          walk(child);
        }
      };
      walk(this);
      return found;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    closest(selector) {
      let node = this;
      while (node) {
        if (node.nodeType === 1 && node.matches(selector)) return node;
        node = node.parentElement;
      }
      return null;
    }
    contains(other) {
      let node = other;
      while (node) {
        if (node === this) return true;
        node = node.parentElement;
      }
      return false;
    }
    addEventListener(type, fn) {
      const list = this._listeners.get(type) ?? [];
      list.push(fn);
      this._listeners.set(type, list);
    }
    dispatchEvent(event) {
      if (!Object.prototype.hasOwnProperty.call(event, "target")) {
        Object.defineProperty(event, "target", { value: this });
      }
      let node = this;
      while (node) {
        const list = node._listeners?.get(event.type) ?? [];
        for (const fn of [...list]) fn.call(node, event);
        if (!event.bubbles) break;
        node = node.parentElement;
      }
      return true;
    }
    click() {
      this.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    }
    focus() { document.activeElement = this; }
    select() {}
  }

  const document = {
    activeElement: null,
    createElement(tag) { return new Element(tag); },
    createElementNS(_namespace, tag) { return new Element(tag); },
    createTextNode(text) { return new TextNode(text); },
  };
  globalThis.document = document;
}
