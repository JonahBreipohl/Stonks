import { average, formatPercent, percentChange } from "./utils.js";
import { scoreNews, summarizeNews } from "./news.js";

function slope(values) {
  const clean = values.filter(Number.isFinite);
  if (clean.length < 2) return 0;
  return percentChange(clean.at(-1), clean[0]) || 0;
}

export function classifyScore(score) {
  if (score >= 2.2) return { label: "Bullish setup", className: "bullish" };
  if (score >= 0.7) return { label: "Constructive setup", className: "constructive" };
  if (score <= -2.2) return { label: "Bearish setup", className: "bearish" };
  if (score <= -0.7) return { label: "Cautious setup", className: "cautious" };
  return { label: "Neutral setup", className: "neutral" };
}

export function buildTrend(bars, metrics) {
  const closes = bars.map((bar) => bar.close);
  const recent = closes.slice(-6);
  const lastThree = closes.slice(-3);
  const recentSlope = slope(recent);
  const shortSlope = slope(lastThree);
  const aboveSma20 = metrics.aboveSma20;
  const fiveDay = metrics.fiveDayPct;
  const oneMonth = metrics.twentyDayPct;

  let pattern = "Range-bound consolidation";
  if (fiveDay > 2 && aboveSma20) pattern = "Short-term uptrend";
  else if (fiveDay < -2 && !aboveSma20) pattern = "Short-term downtrend";
  else if (fiveDay > 1 && !aboveSma20) pattern = "Relief bounce below trend";
  else if (fiveDay < -1 && aboveSma20) pattern = "Pullback within broader trend";
  else if (Math.abs(fiveDay || 0) < 1.25 && Math.abs(shortSlope) < 1.25) pattern = "Sideways consolidation";

  const direction = recentSlope > 1 ? "higher" : recentSlope < -1 ? "lower" : "mostly sideways";
  const averageText = aboveSma20 === true
    ? "above its 20-day average"
    : aboveSma20 === false
      ? "below its 20-day average"
      : "without a clear 20-day average signal";
  const description = `Recent prices are moving ${direction}; the stock is ${averageText}. The 5-day window is ${formatPercent(fiveDay)} and the 1-month trend is ${formatPercent(oneMonth)}, so this reads as ${pattern.toLowerCase()}.`;

  return {
    pattern,
    description,
    recentSlope,
    shortSlope,
    chartPoints: closes.slice(-20)
  };
}

export function summarizeDrivers(metrics, newsSignal) {
  const drivers = [];
  if (Number.isFinite(metrics.gapPct) && Math.abs(metrics.gapPct) >= 0.75) {
    drivers.push(`last/previous-close move ${formatPercent(metrics.gapPct)}`);
  }
  if (Number.isFinite(metrics.fiveDayPct) && Math.abs(metrics.fiveDayPct) >= 1.25) {
    drivers.push(`5-day window ${formatPercent(metrics.fiveDayPct)}`);
  }
  if (Number.isFinite(metrics.twentyDayPct) && Math.abs(metrics.twentyDayPct) >= 4) {
    drivers.push(`1-month trend ${formatPercent(metrics.twentyDayPct)}`);
  }
  if (Number.isFinite(metrics.volumeRatio) && metrics.volumeRatio >= 1.4) {
    drivers.push(`volume ${metrics.volumeRatio.toFixed(1)}x recent average`);
  }
  if (metrics.aboveSma20 === true) drivers.push("price above 20-day average");
  if (metrics.aboveSma20 === false) drivers.push("price below 20-day average");
  if (newsSignal.hits.length) drivers.push(`headline keywords: ${newsSignal.hits.join(", ")}`);
  return drivers.slice(0, 5);
}

export function buildSymbolSignals({ bars, intradayBars, meta, name, news, symbol }) {
  const closes = bars.map((bar) => bar.close);
  const volumes = bars.map((bar) => bar.volume).filter(Number.isFinite);
  const lastBar = bars.at(-1) || {};
  const previousBar = bars.length > 1 ? bars.at(-2) : {};
  const lastPrice = Number.isFinite(meta.regularMarketPrice) ? meta.regularMarketPrice : lastBar.close;
  const previousClose = Number.isFinite(meta.chartPreviousClose) ? meta.chartPreviousClose : previousBar.close;
  const fiveDayReference = intradayBars.length > 1 ? intradayBars[0].close : (closes.length >= 5 ? closes.at(-5) : closes[0]);
  const twentyDayReference = closes.length >= 21 ? closes.at(-21) : closes[0];
  const sma5 = average(closes.slice(-5));
  const sma20 = average(closes.slice(-20));
  const avgVolume = average(volumes.slice(-21, -1));
  const latestVolume = Number.isFinite(lastBar.volume) ? lastBar.volume : null;

  const metrics = {
    symbol,
    name: meta.longName || meta.shortName || name,
    currency: meta.currency || "USD",
    exchange: meta.fullExchangeName || meta.exchangeName || "",
    lastPrice,
    previousClose,
    dayPct: percentChange(lastPrice, previousClose),
    gapPct: percentChange(lastPrice, previousClose),
    fiveDayPct: percentChange(lastPrice, fiveDayReference),
    fiveDayBasis: intradayBars.length > 1 ? "Yahoo 5-day intraday window" : "daily bars fallback",
    twentyDayPct: percentChange(lastPrice, twentyDayReference),
    sma5,
    sma20,
    aboveSma20: Number.isFinite(lastPrice) && Number.isFinite(sma20) ? lastPrice >= sma20 : null,
    volumeRatio: Number.isFinite(latestVolume) && Number.isFinite(avgVolume) && avgVolume > 0 ? latestVolume / avgVolume : null
  };

  let score = 0;
  if (Number.isFinite(metrics.gapPct)) score += Math.max(-1.5, Math.min(1.5, metrics.gapPct / 1.25));
  if (Number.isFinite(metrics.fiveDayPct)) score += Math.max(-1, Math.min(1, metrics.fiveDayPct / 4));
  if (Number.isFinite(metrics.twentyDayPct)) score += Math.max(-1, Math.min(1, metrics.twentyDayPct / 8));
  if (metrics.aboveSma20 === true) score += 0.6;
  if (metrics.aboveSma20 === false) score -= 0.6;
  if (Number.isFinite(metrics.volumeRatio) && metrics.volumeRatio >= 1.5) {
    score += Number.isFinite(metrics.dayPct) && metrics.dayPct >= 0 ? 0.4 : -0.4;
  }

  const newsSignal = scoreNews(news);
  score += newsSignal.score;
  const classification = classifyScore(score);

  return {
    ...metrics,
    score: Number(score.toFixed(2)),
    setup: classification.label,
    setupClass: classification.className,
    trend: buildTrend(bars, metrics),
    drivers: summarizeDrivers(metrics, newsSignal),
    newsSummary: summarizeNews(news, symbol),
    news
  };
}
