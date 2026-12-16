import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = JSON.parse(await readFile(new URL("./package.json", import.meta.url), "utf8"));
const VERSION = pkg.version;

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const PUBLIC_DIR = join(ROOT, "public");
const SRC_DIR = join(ROOT, "src");
const PORT = Number(process.env.PORT) || 4173;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

function resolveRequestPath(urlPath) {
  const clean = urlPath.split("?")[0] || "/";
  if (clean === "/") return join(PUBLIC_DIR, "index.html");
  if (clean.startsWith("/src/")) {
    const rel = clean.slice("/src/".length);
    const target = resolve(SRC_DIR, rel);
    return target.startsWith(SRC_DIR + "/") ? target : null;
  }
  const target = resolve(PUBLIC_DIR, clean.replace(/^\/+/, ""));
  return target.startsWith(PUBLIC_DIR + "/") ? target : null;
}

const server = createServer(async (req, res) => {
  const filePath = resolveRequestPath(req.url || "/");
  if (!filePath) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("Forbidden");
    return;
  }
  const urlPath = (req.url || "").split("?")[0] || "/";
  try {
    let body = await readFile(filePath);
    if (extname(filePath).toLowerCase() === ".html" || urlPath === "/src/i18n.js") {
      // The kicker dictionary keys carry the same version placeholder.
      body = body.toString().replace(/v@VERSION@/g, `v${VERSION}`);
    }
    const type = MIME[extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain", "Cache-Control": "no-cache" });
    res.end("Not found");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`BRUTEST running at http://127.0.0.1:${PORT}`);
});
