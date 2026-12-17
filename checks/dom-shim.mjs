/**
 * Just enough DOM for checks/verify-site.mjs to build a debt card.
 * The page itself never loads this.
 */

class DomNode {
  constructor(tag, ownerDocument) {
    this.ownerDocument = ownerDocument;
    this.parentElement = null;
    this.childNodes = [];
    this._attrs = {};
    this._listeners = new Map();
    this._className = "";
    this._hidden = false;
    this._value = "";
    this.nodeValue = "";
    this.selected = false;
    if (tag === "#text") {
      this.nodeType = 3;
      this.tagName = "#text";
    } else if (tag === "#document") {
      this.nodeType = 9;
      this.tagName = "#document";
    } else {
      this.nodeType = 1;
      this.tagName = String(tag).toUpperCase();
    }
  }

  get className() {
    return this._className;
  }

  set className(value) {
    this._className = String(value);
  }

  get id() {
    return this.getAttribute("id") ?? "";
  }

  get hidden() {
    return this._hidden;
  }

  set hidden(value) {
    this._hidden = Boolean(value);
  }

  get value() {
    if (this.tagName === "SELECT") {
      const chosen = this.childNodes.find((child) => child.selected);
      return chosen?.getAttribute("value") ?? "";
    }
    return this._value;
  }

  set value(next) {
    if (this.tagName === "SELECT") {
      const wanted = String(next);
      let matched = false;
      for (const child of this.childNodes) {
        if (child.nodeType !== 1) continue;
        const isMatch = child.getAttribute("value") === wanted;
        child.selected = isMatch;
        if (isMatch) matched = true;
      }
      this._value = matched ? wanted : "";
      return;
    }
    this._value = String(next);
  }

  get textContent() {
    if (this.nodeType === 3) return this.nodeValue;
    return this.childNodes.map((child) => child.textContent).join("");
  }

  set textContent(value) {
    const text = String(value);
    if (this.nodeType === 3) {
      this.nodeValue = text;
      return;
    }
    this.childNodes = [];
    if (text === "") return;
    const node = this.ownerDocument.createTextNode(text);
    node.parentElement = this;
    this.childNodes.push(node);
  }

  get dataset() {
    const node = this;
    return new Proxy({}, {
      get(_target, prop) {
        if (typeof prop !== "string") return undefined;
        const stored = node.getAttribute(dataAttr(prop));
        return stored == null ? undefined : stored;
      },
      set(_target, prop, value) {
        node.setAttribute(dataAttr(prop), value);
        return true;
      },
    });
  }

  get classList() {
    const node = this;
    return {
      contains(name) {
        return node.className.split(/\s+/).includes(name);
      },
      toggle(name, force) {
        const parts = node.className.split(/\s+/).filter(Boolean);
        const has = parts.includes(name);
        const on = force === undefined ? !has : Boolean(force);
        const next = new Set(parts);
        if (on) next.add(name);
        else next.delete(name);
        node.className = [...next].join(" ");
        return on;
      },
    };
  }

  setAttribute(name, value) {
    this._attrs[name] = String(value);
    if (name === "class") this._className = String(value);
    if (name === "hidden") this._hidden = true;
  }

  getAttribute(name) {
    if (name === "class") return this._className || null;
    return Object.hasOwn(this._attrs, name) ? this._attrs[name] : null;
  }

  append(...nodes) {
    for (const node of nodes) {
      if (node == null) continue;
      node.parentElement = this;
      this.childNodes.push(node);
    }
  }

  remove() {
    const parent = this.parentElement;
    if (!parent) return;
    parent.childNodes = parent.childNodes.filter((child) => child !== this);
    this.parentElement = null;
  }

  replaceChildren(...nodes) {
    this.childNodes = [];
    this.append(...nodes);
  }

  matches(selector) {
    return selector.split(",").some((part) => matchesOne(this, part.trim()));
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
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

  closest(selector) {
    let node = this;
    while (node && node.nodeType === 1) {
      if (node.matches(selector)) return node;
      node = node.parentElement;
    }
    return null;
  }

  contains(node) {
    let current = node;
    while (current) {
      if (current === this) return true;
      current = current.parentElement;
    }
    return false;
  }

  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }

  select() {}

  addEventListener(type, fn, options) {
    const list = this._listeners.get(type) ?? [];
    list.push(fn);
    this._listeners.set(type, list);
    const signal = options && typeof options === "object" ? options.signal : undefined;
    if (signal) signal.addEventListener("abort", () => this.removeEventListener(type, fn));
  }

  removeEventListener(type, fn) {
    const list = this._listeners.get(type);
    if (!list) return;
    const index = list.lastIndexOf(fn);
    if (index >= 0) list.splice(index, 1);
  }

  dispatchEvent(event) {
    const wrapped = {
      type: event.type,
      bubbles: Boolean(event.bubbles),
      detail: event.detail,
      key: event.key,
      relatedTarget: event.relatedTarget ?? null,
      target: this,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    const chain = [];
    let node = this;
    while (node) {
      chain.push(node);
      node = node.parentElement;
    }
    const doc = this.ownerDocument;
    if (wrapped.bubbles && doc && chain.at(-1) !== doc) chain.push(doc);
    for (const current of chain) {
      const list = current._listeners?.get(wrapped.type);
      if (list) {
        for (const fn of [...list]) fn.call(current, wrapped);
      }
      if (!wrapped.bubbles) break;
    }
    return !wrapped.defaultPrevented;
  }
}

function dataAttr(prop) {
  return `data-${prop.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

function matchesOne(node, selector) {
  if (!node || node.nodeType !== 1) return false;
  const attrs = [];
  let rest = selector.replace(/\[[^\]]+\]/g, (token) => {
    attrs.push(token.slice(1, -1).trim());
    return "";
  });
  const classes = [];
  rest = rest.replace(/\.([A-Za-z0-9_-]+)/g, (_, name) => {
    classes.push(name);
    return "";
  });
  const idMatch = rest.match(/#([A-Za-z0-9_-]+)/);
  if (idMatch) rest = rest.replace(idMatch[0], "");
  const tag = rest.trim().toLowerCase();
  if (tag && node.tagName.toLowerCase() !== tag) return false;
  if (idMatch && node.id !== idMatch[1]) return false;
  const classList = node.className.split(/\s+/).filter(Boolean);
  if (classes.some((name) => !classList.includes(name))) return false;
  for (const attr of attrs) {
    const eq = attr.indexOf("=");
    if (eq === -1) {
      if (node.getAttribute(attr) == null) return false;
      continue;
    }
    const key = attr.slice(0, eq).trim();
    let expected = attr.slice(eq + 1).trim();
    if (
      (expected.startsWith('"') && expected.endsWith('"'))
      || (expected.startsWith("'") && expected.endsWith("'"))
    ) {
      expected = expected.slice(1, -1);
    }
    if (node.getAttribute(key) !== expected) return false;
  }
  return true;
}

export function installDom() {
  const document = new DomNode("#document", null);
  document.ownerDocument = document;
  document.activeElement = null;
  document.createElement = (tag) => new DomNode(tag, document);
  document.createElementNS = (_ns, tag) => new DomNode(tag, document);
  document.createTextNode = (text) => {
    const node = new DomNode("#text", document);
    node.nodeValue = String(text);
    return node;
  };
  globalThis.document = document;
  return document;
}
