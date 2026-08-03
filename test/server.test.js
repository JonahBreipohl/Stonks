import assert from "node:assert/strict";
import test from "node:test";
import { createServer, parsePort } from "../src/server.js";

async function withServer(run) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("validates configured ports", () => {
  assert.equal(parsePort("4173"), 4173);
  assert.throws(() => parsePort("0"), /Invalid PORT/);
  assert.throws(() => parsePort("abc"), /Invalid PORT/);
});

test("serves the dashboard with security headers", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^text\/html/);
    assert.match(response.headers.get("content-security-policy"), /default-src 'self'/);
    assert.match(await response.text(), /Stock Pre-market Briefing/);
  });
});

test("blocks static path traversal", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/..%2Fconfig%2Fsettings.json`);
    assert.equal(response.status, 403);
  });
});

test("rejects invalid and cross-origin JSON mutations", async () => {
  await withServer(async (baseUrl) => {
    const invalidJson = await fetch(`${baseUrl}/api/portfolio`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{"
    });
    assert.equal(invalidJson.status, 400);

    const crossOrigin = await fetch(`${baseUrl}/api/portfolio`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://example.com" },
      body: JSON.stringify({ tickers: ["AAPL"] })
    });
    assert.equal(crossOrigin.status, 403);
  });
});

test("rejects oversized JSON mutations before parsing", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/portfolio`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "A".repeat(65 * 1024) })
    });
    assert.equal(response.status, 413);
  });
});
