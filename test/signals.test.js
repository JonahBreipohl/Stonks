import assert from "node:assert/strict";
import test from "node:test";
import { buildSymbolSignals, classifyScore } from "../src/signals.js";

test("classifies score thresholds", () => {
  assert.equal(classifyScore(2.2).className, "bullish");
  assert.equal(classifyScore(0.7).className, "constructive");
  assert.equal(classifyScore(0).className, "neutral");
  assert.equal(classifyScore(-0.7).className, "cautious");
  assert.equal(classifyScore(-2.2).className, "bearish");
});

test("builds finite metrics from daily bars", () => {
  const bars = Array.from({ length: 21 }, (_, index) => ({
    close: 100 + index,
    volume: 1_000 + index * 10
  }));
  const result = buildSymbolSignals({
    bars,
    intradayBars: [],
    meta: { regularMarketPrice: 120, chartPreviousClose: 119, currency: "USD" },
    name: "Test Company",
    news: [],
    symbol: "TEST"
  });

  assert.equal(result.symbol, "TEST");
  assert.equal(result.lastPrice, 120);
  assert.ok(Number.isFinite(result.dayPct));
  assert.ok(Number.isFinite(result.fiveDayPct));
  assert.equal(result.trend.chartPoints.length, 20);
});
