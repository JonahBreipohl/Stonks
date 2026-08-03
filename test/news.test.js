import assert from "node:assert/strict";
import test from "node:test";
import { scoreNews, summarizeNews } from "../src/news.js";

test("scores sentiment keywords as words instead of substrings", () => {
  assert.equal(scoreNews([{ title: "Nonprofit announces execution plan", source: "Example" }]).score, 0);
  assert.ok(scoreNews([{ title: "Company beats forecast and raises guidance", source: "Example" }]).score > 0);
  assert.ok(scoreNews([{ title: "Company misses forecast and cuts guidance", source: "Example" }]).score < 0);
});

test("returns a limited summary when no reliable headlines exist", () => {
  const summary = summarizeNews([{ title: "fetch failed", source: "System" }], "TEST");
  assert.equal(summary.tone, "Limited");
  assert.deepEqual(summary.keyItems, []);
});
