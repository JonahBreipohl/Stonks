import path from "node:path";
import { fileURLToPath } from "node:url";
import { isLikelyTradingDay, nextLikelyTradingDay } from "./calendar.js";
import { loadPortfolio, loadSettings, savePortfolio, saveSettings } from "./fileStore.js";
import { fetchChart, barsFromChart } from "./marketData.js";
import { fetchNews, summarizeNews } from "./news.js";
import { buildSymbolSignals, classifyScore } from "./signals.js";
import { average, normalizeTickers } from "./utils.js";

const __filename = fileURLToPath(import.meta.url);

export { loadPortfolio, loadSettings, normalizeTickers, savePortfolio, saveSettings };

async function analyzeSymbol(symbol, options = {}) {
  const { includeNews = true, name = symbol, maxNews = 6, newsLookbackDays = 2, newsQuery = `${symbol} stock` } = options;
  const [dailyChart, intradayChart, news] = await Promise.all([
    fetchChart(symbol, "1mo", "1d"),
    fetchChart(symbol, "5d", "15m").catch(() => null),
    includeNews ? fetchNews(newsQuery, maxNews, newsLookbackDays) : Promise.resolve([])
  ]);

  return buildSymbolSignals({
    symbol,
    name,
    meta: dailyChart.meta || {},
    bars: barsFromChart(dailyChart),
    intradayBars: intradayChart ? barsFromChart(intradayChart) : [],
    news
  });
}

function normalizeAnalysisItems(items) {
  return (items || []).map((item) => {
    if (typeof item === "string") return { symbol: item };
    return {
      symbol: item.symbol,
      name: item.name || item.symbol,
      newsQuery: item.newsQuery
    };
  }).filter((item) => item.symbol);
}

async function analyzeMany(items, options = {}) {
  const normalized = normalizeAnalysisItems(items);
  const results = await Promise.allSettled(normalized.map((item) => analyzeSymbol(item.symbol, {
    ...options,
    name: item.name,
    newsQuery: item.newsQuery || options.newsQuery || `${item.symbol} stock`
  })));
  return results.map((result, index) => {
    const item = normalized[index];
    if (result.status === "fulfilled") {
      return item.name ? { ...result.value, name: item.name } : result.value;
    }
    return {
      symbol: item.symbol,
      name: item.name || item.symbol,
      error: result.reason?.message || String(result.reason),
      setup: "Data unavailable",
      setupClass: "neutral",
      score: 0,
      drivers: [],
      trend: { pattern: "Unavailable", description: "Market data was not available for this symbol.", chartPoints: [] },
      newsSummary: { tone: "Limited", summary: "News was not analyzed because market data failed.", topics: [], keyItems: [] },
      news: []
    };
  });
}

export async function analyzeWatchlist(items, options = {}) {
  return analyzeMany(items, options);
}

export async function analyzeMarket(settings, options = {}) {
  const market = await analyzeMany(
    settings.marketSymbols.map((item) => item.symbol),
    {
      maxNews: 3,
      newsLookbackDays: settings.newsLookbackDays,
      includeNews: options.includeNews !== false
    }
  );
  const names = new Map(settings.marketSymbols.map((item) => [item.symbol, item.name]));
  for (const item of market) {
    item.name = names.get(item.symbol) || item.name;
  }
  const marketNews = options.includeNews === false ? [] : await fetchNews("stock market futures S&P 500 Nasdaq Federal Reserve", 8, 1);
  const avgScore = average(market.map((item) => item.score));
  const backdrop = classifyScore(avgScore || 0);
  return {
    backdrop: backdrop.label.replace("setup", "backdrop"),
    backdropClass: backdrop.className,
    avgScore: Number((avgScore || 0).toFixed(2)),
    market,
    marketNews,
    newsSummary: summarizeNews(marketNews, "the broad market")
  };
}

function bestBy(items, getter, direction = "desc") {
  const clean = (items || []).filter((item) => Number.isFinite(getter(item)));
  if (!clean.length) return null;
  return [...clean].sort((a, b) => direction === "desc" ? getter(b) - getter(a) : getter(a) - getter(b))[0];
}

function buildDashboardInsights({ portfolioAnalysis, earnings, market }) {
  const bullishCount = portfolioAnalysis.filter((item) => item.score > 0.7).length;
  const cautiousCount = portfolioAnalysis.filter((item) => item.score < -0.7).length;
  const strongest = bestBy(portfolioAnalysis, (item) => item.score, "desc");
  const weakest = bestBy(portfolioAnalysis, (item) => item.score, "asc");
  const biggestMove = bestBy(portfolioAnalysis, (item) => Math.abs(item.fiveDayPct || 0), "desc");
  const nextEarnings = [...(earnings || [])].sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  const focus = [];

  if (strongest) focus.push(`${strongest.symbol} is the strongest portfolio setup at ${strongest.setup.toLowerCase()}.`);
  if (weakest && weakest.symbol !== strongest?.symbol) focus.push(`${weakest.symbol} is the weakest setup to review before taking new risk.`);
  if (biggestMove) focus.push(`${biggestMove.symbol} has the largest 5-day portfolio move.`);
  if (nextEarnings) focus.push(`${nextEarnings.symbol} reports next on ${nextEarnings.date}.`);
  if (market?.backdrop) focus.push(`Broad market reads as ${market.backdrop.toLowerCase()}.`);

  return {
    bullishCount,
    cautiousCount,
    strongest,
    weakest,
    biggestMove,
    nextEarnings,
    focus: focus.slice(0, 5)
  };
}

export async function analyzeDashboard(settings, portfolio, earnings = []) {
  const portfolioTickers = normalizeTickers(portfolio.tickers);
  const [market, portfolioAnalysis, commodities, bonds] = await Promise.all([
    analyzeMarket(settings, { includeNews: false }),
    analyzeWatchlist(portfolioTickers, {
      includeNews: false,
      maxNews: 0,
      newsLookbackDays: settings.newsLookbackDays
    }),
    analyzeWatchlist(settings.commoditySymbols, {
      includeNews: false,
      maxNews: 0,
      newsLookbackDays: settings.newsLookbackDays
    }),
    analyzeWatchlist(settings.bondSymbols, {
      includeNews: false,
      maxNews: 0,
      newsLookbackDays: settings.newsLookbackDays
    })
  ]);

  return {
    generatedAt: new Date().toISOString(),
    dashboardGroups: {
      market: market.market,
      commodities,
      bonds
    },
    market,
    portfolio: portfolioAnalysis,
    insights: buildDashboardInsights({ portfolioAnalysis, earnings, market })
  };
}

export function buildReportFocus(report) {
  const portfolio = report.portfolio || [];
  const commodities = report.commodities || [];
  const bonds = report.bonds || [];
  const focus = [];
  const strongest = bestBy(portfolio, (item) => item.score, "desc");
  const weakest = bestBy(portfolio, (item) => item.score, "asc");
  const commodityMover = bestBy(commodities, (item) => Math.abs(item.fiveDayPct || 0), "desc");
  const bondSignal = bestBy(bonds, (item) => Math.abs(item.score || 0), "desc");

  if (report.market?.backdrop) focus.push(`Market backdrop: ${report.market.backdrop}.`);
  if (strongest) focus.push(`Strongest portfolio setup: ${strongest.symbol} (${strongest.setup}).`);
  if (weakest && weakest.symbol !== strongest?.symbol) focus.push(`Weakest portfolio setup: ${weakest.symbol} (${weakest.setup}).`);
  if (commodityMover) focus.push(`Macro mover: ${commodityMover.symbol} has a ${commodityMover.fiveDayPct >= 0 ? "positive" : "negative"} 5-day move.`);
  if (bondSignal) focus.push(`Rates/bonds signal: ${bondSignal.symbol} is ${bondSignal.setup.toLowerCase()}.`);

  return focus.slice(0, 5);
}

export async function buildBriefing(options = {}) {
  const settings = await loadSettings();
  const portfolio = await loadPortfolio();
  const tradingDay = isLikelyTradingDay(new Date());

  if (settings.skipNonTradingDays && !options.force && !tradingDay.tradingDay) {
    const next = nextLikelyTradingDay(new Date());
    return {
      skipped: true,
      reason: tradingDay.reason,
      nextLikelyTradingDay: next.toISOString().slice(0, 10)
    };
  }

  const portfolioTickers = normalizeTickers(portfolio.tickers);

  const [market, portfolioAnalysis, commodities, bonds] = await Promise.all([
    analyzeMarket(settings),
    analyzeMany(portfolioTickers, {
      maxNews: settings.maxNewsPerTicker,
      newsLookbackDays: settings.newsLookbackDays
    }),
    analyzeWatchlist(settings.commoditySymbols, {
      maxNews: 4,
      newsLookbackDays: settings.newsLookbackDays
    }),
    analyzeWatchlist(settings.bondSymbols, {
      maxNews: 4,
      newsLookbackDays: settings.newsLookbackDays
    })
  ]);

  const report = {
    generatedAt: new Date().toISOString(),
    settings: {
      timezone: settings.timezone,
      reportTimeLocal: settings.reportTimeLocal
    },
    sourceNotes: ["Yahoo Finance chart endpoint", "Google News RSS search"],
    portfolio: portfolioAnalysis,
    market,
    commodities,
    bonds
  };
  report.focus = buildReportFocus(report);

  return {
    skipped: false,
    report
  };
}

export const generateReport = buildBriefing;

async function main() {
  const force = process.argv.includes("--force");
  const result = await generateReport({ force });
  if (result.skipped) {
    console.log(`Skipped: ${result.reason}. Next likely trading day: ${result.nextLikelyTradingDay}`);
    return;
  }
  console.log(`Briefing generated: ${result.report.generatedAt}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
