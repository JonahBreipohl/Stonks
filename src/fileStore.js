import fs from "node:fs/promises";
import path from "node:path";
import { DEFAULT_SETTINGS } from "./constants.js";
import { PORTFOLIO_PATH, SETTINGS_PATH } from "./paths.js";
import { normalizeTickers } from "./utils.js";

const MAX_PORTFOLIO_TICKERS = 100;

export async function readJson(filePath, fallback) {
  try {
    const text = await fs.readFile(filePath, "utf8");
    return JSON.parse(text);
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

export async function writeJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    await fs.writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    await fs.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function loadPortfolio() {
  const portfolio = await readJson(PORTFOLIO_PATH, { tickers: [] });
  return { tickers: normalizeTickers(portfolio.tickers).slice(0, MAX_PORTFOLIO_TICKERS) };
}

export async function savePortfolio(tickers) {
  const portfolio = { tickers: normalizeTickers(tickers).slice(0, MAX_PORTFOLIO_TICKERS) };
  await writeJson(PORTFOLIO_PATH, portfolio);
  return portfolio;
}

export async function loadSettings() {
  const settings = await readJson(SETTINGS_PATH, DEFAULT_SETTINGS);
  return {
    ...DEFAULT_SETTINGS,
    ...settings,
    timezoneOptions: settings.timezoneOptions || DEFAULT_SETTINGS.timezoneOptions
  };
}

export async function saveSettings(patch) {
  const current = await loadSettings();
  const next = {
    ...current,
    ...patch,
    timezoneOptions: DEFAULT_SETTINGS.timezoneOptions
  };
  await writeJson(SETTINGS_PATH, next);
  return next;
}
