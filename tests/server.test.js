// QA regression (T-79): the request handler referenced `clean` — a variable
// scoped to resolveRequestPath — so every non-.html response threw
// ReferenceError, hit the catch, and answered 404 "Not found". The page
// itself loaded, styles.css and the src/*.js modules did not: the app
// rendered unstyled and inert. These tests pin the static server contract.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..");
const PORT = 4273;

let child;
let base;

function get(path) {
  return fetch(base + path).then(async (res) => ({
    status: res.status,
    type: res.headers.get("content-type") || "",
    cache: res.headers.get("cache-control") || "",
    body: await res.text(),
  }));
}

before(async () => {
  child = spawn(process.execPath, [join(ROOT, "server.js")], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise((resolve, reject) => {
    child.stdout.on("data", (chunk) => {
      if (String(chunk).includes("running")) resolve();
    });
    child.stderr.on("data", (chunk) => reject(new Error(String(chunk))));
    child.on("exit", (code) => reject(new Error(`server exited early (${code})`)));
  });
  base = `http://127.0.0.1:${PORT}`;
});

after(() => child.kill());

describe("static server serves the whole app (T-79 QA regression)", () => {
  it("GET / returns index.html as text/html", async () => {
    const res = await get("/");
    assert.equal(res.status, 200, "index served, not 404");
    assert.match(res.type, /^text\/html/);
    assert.ok(res.body.includes("lang-toggle"), "markup intact");
  });

  it("GET /styles.css returns text/css (dark theme + pill styles)", async () => {
    const res = await get("/styles.css");
    assert.equal(res.status, 200, "stylesheet served, not 404");
    assert.match(res.type, /^text\/css/);
    assert.ok(res.body.includes(".lang-toggle"), "pill styles present");
    assert.ok(res.body.includes("--blood"), "palette intact");
  });

  it("GET /src/app.js and /src/i18n.js serve as application/javascript", async () => {
    for (const path of ["/src/app.js", "/src/i18n.js", "/src/nav.js"]) {
      const res = await get(path);
      assert.equal(res.status, 200, `${path} served, not 404`);
      assert.match(res.type, /^application\/javascript/, `${path} typed as JS`);
      assert.notEqual(res.body, "Not found", `${path} not the 404 body`);
    }
  });

  it("substitutes v@VERSION@ in index.html and src/i18n.js", async () => {
    const html = await get("/");
    const i18n = await get("/src/i18n.js");
    assert.ok(!html.body.includes("v@VERSION@"), "index.html version substituted");
    assert.ok(!i18n.body.includes("v@VERSION@"), "i18n.js version substituted");
    assert.match(html.body, /v\d+\.\d+\.\d+/, "real version visible");
  });

  // T-98 hotfix regression: without cache headers, browsers and the CDN
  // heuristically cached i18n.js / app.js across releases — a returning
  // visitor saw the old version kicker, the raw "hub.tile.zom.title" key
  // (stale dictionary) and a dead Zombie tile (stale app.js, no listener).
  it("every response forces revalidation with Cache-Control: no-cache", async () => {
    for (const path of ["/", "/styles.css", "/src/app.js", "/src/i18n.js"]) {
      const res = await get(path);
      assert.match(res.cache, /no-cache/, `${path} carries no-cache`);
    }
  });

  it("unknown paths still 404", async () => {
    const res = await get("/nope.css");
    assert.equal(res.status, 404);
  });
});