import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeDashboard, buildBriefing, loadPortfolio, loadSettings, normalizeTickers, savePortfolio, saveSettings } from "./analyzer.js";
import { fetchPortfolioEarnings } from "./earnings.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const DEFAULT_PORT = 4173;
const DEFAULT_HOST = "127.0.0.1";
const MAX_BODY_BYTES = 64 * 1024;

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function securityHeaders() {
  return {
    "content-security-policy": "default-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY"
  };
}

function sendJson(response, status, payload, method = "GET") {
  response.writeHead(status, {
    ...securityHeaders(),
    "cache-control": "no-store",
    "content-type": "application/json; charset=utf-8"
  });
  response.end(method === "HEAD" ? undefined : JSON.stringify(payload, null, 2));
}

function sendText(response, status, body, method = "GET", extraHeaders = {}) {
  response.writeHead(status, {
    ...securityHeaders(),
    "cache-control": "no-store",
    "content-type": "text/plain; charset=utf-8",
    ...extraHeaders
  });
  response.end(method === "HEAD" ? undefined : body);
}

async function readBody(request) {
  const contentType = String(request.headers["content-type"] || "").split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    throw new HttpError(415, "Expected an application/json request body");
  }

  const declaredLength = Number(request.headers["content-length"]);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    throw new HttpError(413, "Request body is too large");
  }

  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) throw new HttpError(413, "Request body is too large");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  try {
    const payload = JSON.parse(text);
    if (!payload || Array.isArray(payload) || typeof payload !== "object") {
      throw new HttpError(400, "JSON body must be an object");
    }
    return payload;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Request body contains invalid JSON");
  }
}

function isPathInside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function serveFile(request, response, filePath) {
  const resolved = path.resolve(filePath);
  const publicRoot = path.resolve(PUBLIC_DIR);
  if (!isPathInside(publicRoot, resolved)) {
    sendText(response, 403, "Forbidden", request.method);
    return;
  }

  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved);
    response.writeHead(200, {
      ...securityHeaders(),
      "cache-control": "no-cache",
      "content-type": CONTENT_TYPES[ext] || "application/octet-stream"
    });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch (error) {
    if (error.code === "ENOENT") {
      sendText(response, 404, "Not found", request.method);
      return;
    }
    throw error;
  }
}

function tickersFromPayload(payload) {
  if (Array.isArray(payload.tickers)) return normalizeTickers(payload.tickers);
  if (typeof payload.tickers === "string") return normalizeTickers(payload.tickers.split(/[\s,;]+/));
  if (typeof payload.text === "string") return normalizeTickers(payload.text.split(/[\s,;]+/));
  return [];
}

function cleanText(value, fallback = "") {
  const text = String(value || "").trim().slice(0, 200);
  return text || fallback;
}

function normalizeWatchlist(items) {
  if (!Array.isArray(items)) return null;
  return items
    .map((item) => {
      if (typeof item === "string") {
        const symbol = normalizeTickers([item])[0];
        return symbol ? { symbol, name: symbol } : null;
      }
      const symbol = normalizeTickers([item.symbol])[0];
      if (!symbol) return null;
      const next = {
        symbol,
        name: cleanText(item.name, symbol)
      };
      const newsQuery = cleanText(item.newsQuery);
      if (newsQuery) next.newsQuery = newsQuery;
      return next;
    })
    .filter(Boolean)
    .slice(0, 12);
}

function settingsPatchFromPayload(payload, currentSettings) {
  const allowedTimezones = new Set((currentSettings.timezoneOptions || []).map((option) => option.value));
  const patch = {};
  if (allowedTimezones.has(payload.timezone)) patch.timezone = payload.timezone;
  if (typeof payload.reportTimeLocal === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(payload.reportTimeLocal)) {
    patch.reportTimeLocal = payload.reportTimeLocal;
  }
  if (payload.theme === "light" || payload.theme === "dark") patch.theme = payload.theme;

  for (const key of ["marketSymbols", "commoditySymbols", "bondSymbols"]) {
    const watchlist = normalizeWatchlist(payload[key]);
    if (watchlist) patch[key] = watchlist;
  }

  return patch;
}

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/portfolio") {
    sendJson(response, 200, await loadPortfolio(), request.method);
    return;
  }

  if ((request.method === "POST" || request.method === "PUT") && url.pathname === "/api/portfolio") {
    const payload = await readBody(request);
    const tickers = tickersFromPayload(payload);
    const saved = await savePortfolio(tickers);
    sendJson(response, 200, saved, request.method);
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/settings") {
    sendJson(response, 200, await loadSettings(), request.method);
    return;
  }

  if ((request.method === "POST" || request.method === "PUT") && url.pathname === "/api/settings") {
    const payload = await readBody(request);
    const settings = await loadSettings();
    sendJson(response, 200, await saveSettings(settingsPatchFromPayload(payload, settings)), request.method);
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/report") {
    const payload = await readBody(request).catch(() => ({}));
    const result = await buildBriefing({ force: Boolean(payload.force) });
    sendJson(response, 200, {
      skipped: result.skipped,
      reason: result.reason,
      nextLikelyTradingDay: result.nextLikelyTradingDay,
      generatedAt: result.report?.generatedAt,
      report: result.report
    }, request.method);
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/briefing") {
    sendJson(response, 200, await buildBriefing({ force: true }), request.method);
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/earnings") {
    const portfolio = await loadPortfolio();
    const days = Number(url.searchParams.get("days") || 120);
    sendJson(response, 200, await fetchPortfolioEarnings(portfolio.tickers, { days }), request.method);
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/dashboard") {
    const [settings, portfolio] = await Promise.all([loadSettings(), loadPortfolio()]);
    sendJson(response, 200, await analyzeDashboard(settings, portfolio), request.method);
    return;
  }

  sendJson(response, 404, { error: "Unknown API route" }, request.method);
}

function requestOriginIsAllowed(request, url) {
  const origin = request.headers.origin;
  return !origin || origin === url.origin;
}

function requestHostIsAllowed(url, configuredHost) {
  const allowedHost = String(configuredHost).toLowerCase();
  const requestHost = url.hostname.toLowerCase();
  if (allowedHost === "0.0.0.0" || allowedHost === "::") return true;
  if (allowedHost === "127.0.0.1" || allowedHost === "::1" || allowedHost === "localhost") {
    return requestHost === "127.0.0.1" || requestHost === "[::1]" || requestHost === "localhost";
  }
  return requestHost === allowedHost;
}

export function createServer({ host = process.env.HOST || DEFAULT_HOST } = {}) {
  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

      if (!requestHostIsAllowed(url, host)) {
        throw new HttpError(421, "Request host is not allowed");
      }

      if (!["GET", "HEAD", "POST", "PUT"].includes(request.method)) {
        sendText(response, 405, "Method not allowed", request.method, { allow: "GET, HEAD, POST, PUT" });
        return;
      }

      if ((request.method === "POST" || request.method === "PUT") && !requestOriginIsAllowed(request, url)) {
        throw new HttpError(403, "Cross-origin changes are not allowed");
      }

      if (url.pathname.startsWith("/api/")) {
        await handleApi(request, response, url);
        return;
      }

      if (request.method !== "GET" && request.method !== "HEAD") {
        sendText(response, 405, "Method not allowed", request.method, { allow: "GET, HEAD" });
        return;
      }

      if (url.pathname === "/") {
        await serveFile(request, response, path.join(PUBLIC_DIR, "index.html"));
        return;
      }

      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        throw new HttpError(400, "URL contains invalid encoding");
      }
      await serveFile(request, response, path.join(PUBLIC_DIR, pathname));
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      if (status >= 500) console.error(error);
      if (!response.headersSent) sendJson(response, status, { error: status >= 500 ? "Internal server error" : error.message }, request.method);
      else response.end();
    }
  });
}

export function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: ${value}`);
  }
  return port;
}

export function startServer({ host = process.env.HOST || DEFAULT_HOST, port = parsePort(process.env.PORT || DEFAULT_PORT) } = {}) {
  const server = createServer({ host });
  server.listen(port, host, () => {
    console.log(`Stock pre-market dashboard running at http://${host}:${port}`);
  });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer();
}
