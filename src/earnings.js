import { fetchJson } from "./http.js";
import { normalizeTickers } from "./utils.js";

const DEFAULT_LOOKAHEAD_DAYS = 120;
const MAX_LOOKAHEAD_DAYS = 180;
const FETCH_CONCURRENCY = 6;

const NASDAQ_HEADERS = {
  accept: "application/json, text/plain, */*",
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125 Safari/537.36",
  origin: "https://www.nasdaq.com",
  referer: "https://www.nasdaq.com/"
};

function clampDays(days) {
  if (!Number.isFinite(days)) return DEFAULT_LOOKAHEAD_DAYS;
  return Math.min(Math.max(Math.trunc(days), 1), MAX_LOOKAHEAD_DAYS);
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfToday(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function calendarDates(days, fromDate = new Date()) {
  const start = startOfToday(fromDate);
  return Array.from({ length: days }, (_, index) => dateKey(addDays(start, index)));
}

function normalizeNasdaqTime(value) {
  const labels = {
    "time-pre-market": "Pre-market",
    "time-after-hours": "After hours",
    "time-not-supplied": "Time not supplied",
    "time-during-market": "During market"
  };
  return labels[value] || value || "Time not supplied";
}

function cleanValue(value) {
  if (value === undefined || value === null || value === "" || value === "N/A") return null;
  return String(value);
}

function normalizeRow(row, date) {
  return {
    date,
    symbol: String(row.symbol || "").toUpperCase(),
    name: cleanValue(row.name),
    time: normalizeNasdaqTime(row.time),
    marketCap: cleanValue(row.marketCap),
    fiscalQuarterEnding: cleanValue(row.fiscalQuarterEnding),
    epsForecast: cleanValue(row.epsForecast),
    noOfEsts: cleanValue(row.noOfEsts),
    lastYearReportDate: cleanValue(row.lastYearRptDt),
    lastYearEps: cleanValue(row.lastYearEPS)
  };
}

async function fetchNasdaqEarningsDate(date) {
  const url = `https://api.nasdaq.com/api/calendar/earnings?date=${encodeURIComponent(date)}`;
  const data = await fetchJson(url, {
    timeoutMs: 12000,
    attempts: 2,
    headers: NASDAQ_HEADERS
  });
  return data?.data?.rows || [];
}

async function collectCalendarRows(dates) {
  const rows = [];
  const errors = [];

  for (let index = 0; index < dates.length; index += FETCH_CONCURRENCY) {
    const batch = dates.slice(index, index + FETCH_CONCURRENCY);
    const results = await Promise.allSettled(batch.map((date) => fetchNasdaqEarningsDate(date)));
    results.forEach((result, resultIndex) => {
      const date = batch[resultIndex];
      if (result.status === "fulfilled") {
        rows.push(...result.value.map((row) => normalizeRow(row, date)));
      } else {
        errors.push({ date, message: result.reason?.message || String(result.reason) });
      }
    });
  }

  return { rows, errors };
}

export async function fetchPortfolioEarnings(tickers, options = {}) {
  const portfolioTickers = normalizeTickers(tickers);
  const days = clampDays(Number(options.days));
  const dates = calendarDates(days, options.fromDate || new Date());
  const symbolSet = new Set(portfolioTickers);

  if (!portfolioTickers.length) {
    return {
      generatedAt: new Date().toISOString(),
      source: "Nasdaq earnings calendar",
      days,
      tickers: [],
      earnings: [],
      errors: []
    };
  }

  const { rows, errors } = await collectCalendarRows(dates);
  const earnings = rows
    .filter((row) => symbolSet.has(row.symbol))
    .sort((a, b) => `${a.date}-${a.symbol}`.localeCompare(`${b.date}-${b.symbol}`));

  return {
    generatedAt: new Date().toISOString(),
    source: "Nasdaq earnings calendar",
    days,
    tickers: portfolioTickers,
    earnings,
    errors
  };
}
