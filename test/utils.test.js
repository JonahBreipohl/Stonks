import assert from "node:assert/strict";
import test from "node:test";
import { average, normalizeTicker, normalizeTickers, percentChange } from "../src/utils.js";

test("normalizes and deduplicates supported ticker symbols", () => {
  assert.equal(normalizeTicker(" brk.b "), "BRK.B");
  assert.deepEqual(normalizeTickers(["aapl", "AAPL", "^vix", "GC=F"]), ["AAPL", "^VIX", "GC=F"]);
  assert.equal(normalizeTicker("A".repeat(21)), "");
});

test("computes averages and percentage changes safely", () => {
  assert.equal(average([1, null, 3]), 2);
  assert.equal(average([]), null);
  assert.equal(percentChange(110, 100), 10);
  assert.equal(percentChange(10, 0), null);
});
