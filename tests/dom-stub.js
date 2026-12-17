// Mini DOM harness for boot-level smoke tests (Node, zero dependencies).
// Parses a well-formed HTML string (our public/index.html) into a tiny element
// tree good enough to boot src/app.js in Node: ids, classes, dataset, hidden,
// listeners, appendChild, innerHTML reset, closest, and simple selectors
// ("tag", "#id", ".cls", ".a.b", "#id .cls", "#game-x .score-card.winner").
// Not a browser — enough to catch boot-time throws and view routing.

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

class ClassList {
  constructor(el) {
    this.el = el;
    this.set = new Set();
  }
  add(...names) { for (const n of names) if (n) this.set.add(n); this._sync(); }
  remove(...names) { for (const n of names) this.set.delete(n); this._sync(); }
  toggle(name, force) {
    const on = force === undefined ? !this.set.has(name) : Boolean(force);
    if (on) this.set.add(name); else this.set.delete(name);
    this._sync();
    return on;
  }
  contains(name) { return this.set.has(name); }
  _sync() { this.el._className = [...this.set].join(" "); }
}

class Style {
  constructor() { this._vars = {}; }
  setProperty(name, value) { this._vars[name] = value; }
}

// Faithful `element.children`: like a browser's HTMLCollection it is a live,
// indexable, iterable view with length/item/forEach — and NO array methods
// (no find/filter/map/slice). T-122 QA regression: spider-ui called
// children.find(), which the stub's plain array tolerated but the real DOM
// threw on — killing app.js module evaluation before the deep-link handler.
function childCollection(el) {
  const target = {
    get length() { return el._kids.length; },
    item(i) { return el._kids[i] ?? null; },
    forEach(fn, thisArg) { el._kids.forEach(fn, thisArg); },
    [Symbol.iterator]() { return el._kids[Symbol.iterator](); },
  };
  return new Proxy(target, {
    get(t, prop) {
      if (typeof prop === "string" && /^\d+$/.test(prop)) return el._kids[Number(prop)];
      return t[prop];
    },
    has(_t, prop) {
      return (typeof prop === "string" && /^\d+$/.test(prop)) || prop in target;
    },
  });
}

export class El {
  constructor(tagName) {
    this.tagName = (tagName || "div").toUpperCase();
    this._kids = [];
    this._kidsView = childCollection(this);
    this.parent = null;
    this.attributes = new Map();
    this.dataset = {};
    this.classList = new ClassList(this);
    this.style = new Style();
    this._className = "";
    this._listeners = new Map();
    this.id = "";
    this.hidden = false;
    this.textContent = "";
    this._innerHTML = "";
    this.value = "";
    this.checked = false;
    this.disabled = false;
    this.offsetWidth = 100;
    this.offsetHeight = 100;
    this.ownerDocument = null;
  }

  get className() { return this._className; }

  get children() { return this._kidsView; }

  // innerHTML behaves like the DOM's: setting it wipes children and stores the
  // markup string (the app clears containers with innerHTML = "" then appends).
  get innerHTML() { return this._innerHTML; }
  set innerHTML(markup) {
    this._innerHTML = String(markup);
    this._kids = [];
  }
  set className(v) {
    this._className = v;
    this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean));
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name === "id") this.id = String(value);
    if (name === "class") this.className = value;
    if (name === "hidden") this.hidden = true;
    if (name.startsWith("data-")) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[key] = String(value);
    }
  }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === "hidden") this.hidden = false;
  }
  hasAttribute(name) { return this.attributes.has(name); }

  appendChild(child) {
    child.parent = this;
    child.ownerDocument = this.ownerDocument;
    this._kids.push(child);
    return child;
  }
  append(...nodes) {
    for (const n of nodes) {
      const child = n instanceof El ? n : { textContent: String(n), parent: this };
      if (child instanceof El) {
        child.parent = this;
        child.ownerDocument = this.ownerDocument;
      }
      this._kids.push(child);
    }
  }
  removeChild(child) {
    const i = this._kids.indexOf(child);
    if (i >= 0) this._kids.splice(i, 1);
    return child;
  }
  remove() { this.parent?.removeChild(this); }

  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const fns = this._listeners.get(type);
    if (fns) this._listeners.set(type, fns.filter((f) => f !== fn));
  }
  dispatch(type, event = {}) {
    const ev = { type, target: this, preventDefault() {}, stopPropagation() {}, ...event };
    for (const fn of this._listeners.get(type) ?? []) fn(ev);
    // Bubble like the DOM so container listeners fire too.
    let node = this.parent;
    while (node) {
      for (const fn of node._listeners.get(type) ?? []) fn(ev);
      node = node.parent;
    }
  }
  click() { this.dispatch("click"); }

  getBoundingClientRect() {
    return { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 };
  }
  focus() {
    // Track the focused element like the real DOM. Owner-document links can
    // lag on freshly appended subtrees, so walk the parent chain for the doc.
    let top = this;
    while (top.parent) top = top.parent;
    const d = top.ownerDocument;
    if (d) d.activeElement = this;
  }
  blur() {
    let top = this;
    while (top.parent) top = top.parent;
    const d = top.ownerDocument;
    if (d && d.activeElement === this) d.activeElement = null;
  }
  setSelectionRange() {}
  // Records the last scrollIntoView options so tests can assert a reveal
  // (real browsers get the same call; the stub keeps it observable).
  scrollIntoView(opts) { this._scrolledIntoView = opts ?? true; }

  closest(selector) {
    let node = this;
    while (node) {
      if (matchesCompound(node, selector)) return node;
      node = node.parent;
    }
    return null;
  }
  matches(selector) { return matchesCompound(this, selector); }

  querySelectorAll(selector) {
    const out = [];
    const groups = selector.split(",").map((s) => s.trim()).filter(Boolean);
    const walk = (el) => {
      for (const child of el.children) {
        if (groups.some((g) => matchesDescendant(child, g))) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}

function matchesCompound(el, compound) {
  const tag = compound.match(/^[a-zA-Z][\w-]*/);
  if (tag && el.tagName !== tag[0].toUpperCase()) return false;
  for (const m of compound.matchAll(/#([\w-]+)/g)) if (el.id !== m[1]) return false;
  for (const m of compound.matchAll(/\.([\w-]+)/g)) if (!el.classList.contains(m[1])) return false;
  for (const m of compound.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
    if (!el.hasAttribute(m[1])) return false;
    if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
  }
  return true;
}

// Descendant combinators: "a b" matches el when el matches "b" and some
// ancestor matches "a". Single-token selectors fall through to compound match.
function matchesDescendant(el, selector) {
  const tokens = selector.split(/\s+/);
  if (tokens.length === 1) return matchesCompound(el, tokens[0]);
  if (!matchesCompound(el, tokens[tokens.length - 1])) return false;
  let node = el.parent;
  for (let i = tokens.length - 2; i >= 0; i--) {
    while (node && !matchesCompound(node, tokens[i])) node = node.parent;
    if (!node) return false;
    node = node.parent;
  }
  return true;
}

const ATTR_RE = /([a-zA-Z0-9_:@.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

function parseAttributes(raw, el) {
  for (const m of raw.matchAll(ATTR_RE)) {
    const name = m[1];
    const value = m[2] ?? m[3] ?? m[4] ?? "";
    el.setAttribute(name, value);
  }
}

// Parse an HTML string into an element tree. Handles our generated markup:
// tags, attributes, void elements, comments, script/style bodies, no entities.
export function parseHtml(html) {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "<$1></$1>");
  const root = new El("html");
  root.ownerDocument = null;
  const stack = [root];
  const tagRe = /<\/?([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"])*)>/g;
  for (const m of cleaned.matchAll(tagRe)) {
    const [full, name, attrRaw] = m;
    const tag = name.toLowerCase();
    if (full.startsWith("</")) {
      if (stack.length > 1 && stack[stack.length - 1].tagName === tag.toUpperCase()) stack.pop();
      continue;
    }
    const el = new El(tag);
    parseAttributes(attrRaw, el);
    stack[stack.length - 1].appendChild(el);
    if (!VOID.has(tag) && !full.endsWith("/>")) stack.push(el);
  }
  return root;
}

export function makeDocument(html) {
  const root = parseHtml(html);
  const byId = new Map();
  const walk = (el) => {
    for (const child of el.children) {
      if (child.id && !byId.has(child.id)) byId.set(child.id, child);
      walk(child);
    }
  };
  walk(root);

  const document = {
    documentElement: root,
    body: root.children[0]?.tagName === "BODY" ? root.children[0] : root,
    createElement: (tag) => new El(tag),
    createTextNode: (text) => ({ textContent: text }),
    getElementById: (id) => byId.get(id) ?? null,
    querySelector: (sel) => root.querySelector(sel),
    querySelectorAll: (sel) => root.querySelectorAll(sel),
    addEventListener() {},
    activeElement: null,
    readyState: "complete",
  };
  // Wire ownerDocument through the whole tree so El.focus() can record the
  // focused element on the document (dialog focus contracts).
  const wireOwner = (el) => {
    el.ownerDocument = document;
    for (const child of el.children) if (child instanceof El) wireOwner(child);
  };
  wireOwner(root);
  return document;
}

export function makeWindow({ document, hash = "", reduceMotion = false } = {}) {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  // Session storage: a separate, non-persistent store (T-105 greeting guard).
  const sessionStore = new Map();
  const sessionStorage = {
    getItem: (k) => (sessionStore.has(k) ? sessionStore.get(k) : null),
    setItem: (k, v) => sessionStore.set(k, String(v)),
    removeItem: (k) => sessionStore.delete(k),
    clear: () => sessionStore.clear(),
  };
  const win = {
    document,
    location: { hash, href: "http://localhost/#" + hash, pathname: "/", search: "" },
    localStorage,
    sessionStorage,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    // history.replaceState (T-113 trophy deep link strips the hash): keep the
    // stub's location in step, like a real browser's history API.
    history: {
      replaceState(_state, _title, url) {
        const next = String(url ?? "");
        win.location.hash = next.includes("#") ? next.slice(next.indexOf("#") + 1) : "";
        win.location.href = "http://localhost/" + (win.location.hash ? "#" + win.location.hash : "");
      },
    },
    scrollTo() {},
    // Unref'd timers: real-clock timers that never hold the test process open
    // (greeting holds, fallback cleanups). They fire while the loop is busy.
    setTimeout: (fn, ms) => {
      const id = setTimeout(fn, ms);
      if (typeof id?.unref === "function") id.unref();
      return id;
    },
    clearTimeout: (id) => clearTimeout(id),
    matchMedia: (q) => ({ matches: reduceMotion && String(q).includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame: (fn) => 0, // schedule but never run: no animation loops
    cancelAnimationFrame() {},
    addEventListener(type, fn) {
      const map = (this._listeners ??= new Map());
      map.set(type, [...(map.get(type) ?? []), fn]);
    },
    _listeners: new Map(),
    _fire(type, event = {}) {
      for (const fn of this._listeners.get(type) ?? []) fn(event);
    },
  };
  return win;
}

// Install stubs as globals for a dynamic `import()` of src/app.js. Returns a
// restore() that removes them again.
export function installGlobals({ html, hash = "", reduceMotion = false, seed = {} }) {
  const document = makeDocument(html);
  const win = makeWindow({ document, hash, reduceMotion });
  for (const [key, value] of Object.entries(seed)) win.localStorage.setItem(key, String(value));
  const saved = {};
  const put = (key, value) => {
    saved[key] = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {
      value,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  };
  put("window", win);
  put("document", document);
  put("localStorage", win.localStorage);
  put("navigator", { language: "en", userAgent: "node" });
  return { window: win, document, restore() {
    for (const [key, desc] of Object.entries(saved)) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete globalThis[key];
    }
  } };
}