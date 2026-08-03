import { fetchJson } from "./http.js";

export async function fetchChart(symbol, range = "1mo", interval = "1d") {
  const encoded = encodeURIComponent(symbol);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=${range}&interval=${interval}&includePrePost=true&events=div%2Csplits`;
  const data = await fetchJson(url);
  const result = data?.chart?.result?.[0];
  if (!result) {
    const message = data?.chart?.error?.description || "No chart data returned";
    throw new Error(`${symbol}: ${message}`);
  }
  return result;
}

export function barsFromChart(chart) {
  const timestamps = chart.timestamp || [];
  const quote = chart.indicators?.quote?.[0] || {};
  return timestamps
    .map((timestamp, index) => ({
      timestamp,
      date: new Date(timestamp * 1000).toISOString(),
      open: quote.open?.[index],
      high: quote.high?.[index],
      low: quote.low?.[index],
      close: quote.close?.[index],
      volume: quote.volume?.[index]
    }))
    .filter((bar) => Number.isFinite(bar.close));
}
