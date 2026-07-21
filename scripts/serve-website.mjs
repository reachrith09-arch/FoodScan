/**
 * Serves `website/` on http://127.0.0.1:<port> — no npx/network required.
 * If the default port is busy (Expo, other tools), tries the next ports automatically.
 */
import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { access, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..", "website");
const basePort = Number(process.env.PORT || 3333);
const maxPort = basePort + 30;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".json": "application/json; charset=utf-8",
};

function resolvePath(urlPath) {
  let p = decodeURIComponent(urlPath.split("?")[0]);
  if (p === "/" || p === "") p = "/index.html";
  const segments = p.split("/").filter(Boolean);
  for (const seg of segments) {
    if (seg === "..") return null;
  }
  return path.join(root, ...segments);
}

async function handleRequest(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end();
    return;
  }
  const filePath = resolvePath(new URL(req.url ?? "/", "http://127.0.0.1").pathname);
  if (!filePath) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  try {
    const s = await stat(filePath);
    if (s.isDirectory()) {
      const indexPath = path.join(filePath, "index.html");
      try {
        await access(indexPath);
      } catch {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": MIME[".html"] });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      createReadStream(indexPath).pipe(res);
      return;
    }
  } catch {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  createReadStream(filePath).pipe(res);
}

function openBrowser(url) {
  if (process.env.CI || process.env.NO_OPEN) return;
  const onErr = (e) => {
    if (e) console.warn("  (Could not open browser automatically — paste the URL above into Safari or Chrome.)");
  };
  if (process.platform === "darwin") {
    execFile("open", [url], onErr);
  } else if (process.platform === "win32") {
    execFile("cmd", ["/c", "start", "", url], { shell: true }, onErr);
  } else {
    execFile("xdg-open", [url], onErr);
  }
}

function listen(port) {
  if (port > maxPort) {
    console.error(`No free port between ${basePort} and ${maxPort}. Set PORT=8787 or free a port.`);
    process.exit(1);
  }

  const server = http.createServer(handleRequest);

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.warn(`  Port ${port} is in use, trying ${port + 1}…`);
      listen(port + 1);
    } else {
      console.error(err);
      process.exit(1);
    }
  });

  server.listen(port, "127.0.0.1", () => {
    const url = `http://127.0.0.1:${port}/`;
    const alt = `http://localhost:${port}/`;
    console.log("");
    console.log("  ┌─────────────────────────────────────────────────────────");
    console.log("  │  FoodScan website is running.");
    console.log("  │");
    console.log(`  │  Open:  ${url}`);
    console.log(`  │     or  ${alt}`);
    console.log("  │");
    console.log("  │  Stop: Ctrl+C in this terminal.");
    console.log("  └─────────────────────────────────────────────────────────");
    console.log("");
    openBrowser(url);
  });
}

listen(basePort);
