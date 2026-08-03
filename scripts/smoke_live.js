import { buildBriefing } from "../src/analyzer.js";

const result = await buildBriefing({ force: true });
const report = result.report;
const items = [report.market.market, report.portfolio, report.commodities, report.bonds].flat();
const marketDataFailures = items
  .filter((item) => item.error)
  .map((item) => ({ symbol: item.symbol, error: item.error }));
const newsFetchFailures = [report.market.marketNews, ...items.map((item) => item.news || [])]
  .flat()
  .filter((item) => item.source === "System")
  .map((item) => item.title);

console.log(JSON.stringify({
  generatedAt: report.generatedAt,
  symbolsAnalyzed: items.length,
  marketDataFailures,
  newsFetchFailures
}, null, 2));

if (marketDataFailures.length || newsFetchFailures.length) process.exitCode = 1;
