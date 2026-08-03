import assert from "node:assert/strict";
import test from "node:test";
import { isLikelyTradingDay, marketHolidayKeys, nextLikelyTradingDay } from "../src/calendar.js";

test("recognizes weekends and common U.S. market holidays", () => {
  assert.deepEqual(isLikelyTradingDay(new Date(2026, 6, 4)), { tradingDay: false, reason: "Weekend" });
  assert.deepEqual(isLikelyTradingDay(new Date(2026, 6, 3)), { tradingDay: false, reason: "U.S. market holiday" });
  assert.deepEqual(isLikelyTradingDay(new Date(2026, 6, 6)), { tradingDay: true, reason: "Regular trading day" });
});

test("includes a New Year's Day observance that falls in the previous year", () => {
  assert.equal(marketHolidayKeys(2021).has("2021-12-31"), true);
});

test("finds the next likely trading day", () => {
  assert.equal(nextLikelyTradingDay(new Date(2026, 6, 2)).toISOString().slice(0, 10), "2026-07-06");
});
