const updateBriefing = document.querySelector("#updateBriefing");
const themeToggle = document.querySelector("#themeToggle");
const timezoneSelect = document.querySelector("#timezoneSelect");
const updateNotice = document.querySelector("#updateNotice");
const briefingTime = document.querySelector("#briefingTime");
const macroSection = document.querySelector("#macroSection");
const macroToggle = document.querySelector("#macroToggle");
const macroAnalysis = document.querySelector("#macroAnalysis");
const glanceGrid = document.querySelector("#glanceGrid");
const portfolioAnalysis = document.querySelector("#portfolioAnalysis");
const portfolioCount = document.querySelector("#portfolioCount");
const settingsForm = document.querySelector("#settingsForm");
const settingsStatus = document.querySelector("#settingsStatus");
const tickerInput = document.querySelector("#tickerInput");
const marketSymbolsInput = document.querySelector("#marketSymbolsInput");
const commoditySymbolsInput = document.querySelector("#commoditySymbolsInput");
const bondSymbolsInput = document.querySelector("#bondSymbolsInput");

const MACRO_COLLAPSED_KEY = "stockBriefing.macroCollapsed";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseTickers(text) {
  return [...new Set(text.split(/[\s,;]+/).map((ticker) => ticker.trim().toUpperCase()).filter(Boolean))];
}

function parseWatchlist(text) {
  return text.split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.includes("|") ? line.split("|") : line.split(",");
      const [symbol, name, newsQuery] = parts.map((part) => part.trim());
      return { symbol, name: name || symbol, newsQuery: newsQuery || undefined };
    })
    .filter((item) => item.symbol);
}

function watchlistToText(items = []) {
  return items.map((item) => [item.symbol, item.name, item.newsQuery].filter(Boolean).join(" | ")).join("\n");
}

function safeExternalUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "#";
  } catch {
    return "#";
  }
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: { "content-type": "application/json" },
    ...options
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data;
}

function formatPercent(value) {
  if (!Number.isFinite(value)) return "n/a";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "n/a";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function directionClass(value) {
  if (!Number.isFinite(value) || value === 0) return "flat";
  return value > 0 ? "up" : "down";
}

function setupClass(item) {
  return item?.setupClass || "neutral";
}

function setupBadge(item) {
  return `<span class="setup-badge ${escapeHtml(setupClass(item))}">${escapeHtml(item?.setup || "n/a")}</span>`;
}

function formatNewsDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
}

function sparkline(points = []) {
  const clean = points.filter(Number.isFinite);
  if (clean.length < 2) return "<div class=\"sparkline empty\"></div>";
  const width = 180;
  const height = 54;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const step = width / (clean.length - 1);
  const path = clean.map((value, index) => {
    const x = index * step;
    const y = height - ((value - min) / span) * (height - 8) - 4;
    return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const trend = clean.at(-1) >= clean[0] ? "up-stroke" : "down-stroke";
  return `<svg class="sparkline" viewBox="0 0 ${width} ${height}" role="img" aria-label="Recent trend">
    <path class="gridline" d="M0,${height - 4} L${width},${height - 4}"></path>
    <path class="${trend}" d="${path}"></path>
  </svg>`;
}

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  themeToggle.textContent = next === "dark" ? "Light" : "Dark";
}

function setNotice(message, type = "") {
  updateNotice.textContent = message;
  updateNotice.className = `notice full ${type}`.trim();
}

function setMacroCollapsed(collapsed) {
  macroSection.classList.toggle("is-collapsed", collapsed);
  macroToggle.textContent = collapsed ? "Expand" : "Minimize";
  macroToggle.setAttribute("aria-expanded", String(!collapsed));
  localStorage.setItem(MACRO_COLLAPSED_KEY, String(collapsed));
}

function renderNewsBlock(item) {
  if (!item.newsSummary) return "";
  const details = item.newsSummary.details || [];
  const links = item.newsSummary.keyItems || [];
  return `
    <section class="news-block">
      <h4>Recent news read</h4>
      <p>${escapeHtml(item.newsSummary.summary)}</p>
      ${details.length ? `<ul class="news-details">${details.slice(0, 4).map((detail) => `<li>${escapeHtml(detail)}</li>`).join("")}</ul>` : ""}
      ${links.length ? `<div class="news-links">
        ${links.slice(0, 5).map((newsItem) => `
          <a href="${escapeHtml(safeExternalUrl(newsItem.link))}" target="_blank" rel="noopener noreferrer">
            <span>${escapeHtml(newsItem.source || "News")}${formatNewsDate(newsItem.pubDate) ? ` - ${escapeHtml(formatNewsDate(newsItem.pubDate))}` : ""}</span>
            <strong>${escapeHtml(newsItem.title)}</strong>
          </a>
        `).join("")}
      </div>` : ""}
    </section>
  `;
}

function renderAnalysisCard(item) {
  const drivers = item.drivers?.length ? item.drivers : ["No dominant technical or news driver detected."];
  return `
    <article class="analysis-card ${escapeHtml(setupClass(item))}">
      <div class="card-topline">
        <div>
          <h3>${escapeHtml(item.symbol)}</h3>
          <p>${escapeHtml(item.name || item.symbol)}</p>
        </div>
        ${setupBadge(item)}
      </div>
      ${item.error ? `<p class="error">${escapeHtml(item.error)}</p>` : ""}
      <dl class="metrics">
        <div><dt>Last</dt><dd>${formatNumber(item.lastPrice)}</dd></div>
        <div><dt>Today</dt><dd class="${directionClass(item.dayPct)}">${formatPercent(item.dayPct)}</dd></div>
        <div><dt>5-day</dt><dd class="${directionClass(item.fiveDayPct)}">${formatPercent(item.fiveDayPct)}</dd></div>
        <div><dt>1-month</dt><dd class="${directionClass(item.twentyDayPct)}">${formatPercent(item.twentyDayPct)}</dd></div>
        <div><dt>Volume</dt><dd>${Number.isFinite(item.volumeRatio) ? `${item.volumeRatio.toFixed(1)}x` : "n/a"}</dd></div>
        <div><dt>Score</dt><dd>${formatNumber(item.score)}</dd></div>
      </dl>
      <section class="trend-block">
        <div>
          <h4>${escapeHtml(item.trend?.pattern || "Trend unavailable")}</h4>
          <p>${escapeHtml(item.trend?.description || "Trend data was not available.")}</p>
        </div>
        ${sparkline(item.trend?.chartPoints || [])}
      </section>
      <div class="drivers">${drivers.slice(0, 5).map((driver) => `<span>${escapeHtml(driver)}</span>`).join("")}</div>
      ${renderNewsBlock(item)}
    </article>
  `;
}

function renderAnalysisGroup(label, items = []) {
  return `
    <section class="analysis-group">
      <h3>${escapeHtml(label)}</h3>
      <div class="analysis-grid">${items.map(renderAnalysisCard).join("") || "<p class=\"hint\">No data available.</p>"}</div>
    </section>
  `;
}

function bestBy(items, getter, direction = "desc") {
  const clean = (items || []).filter((item) => Number.isFinite(getter(item)));
  if (!clean.length) return null;
  return [...clean].sort((a, b) => direction === "desc" ? getter(b) - getter(a) : getter(a) - getter(b))[0];
}

function renderGlance(report) {
  const portfolio = report.portfolio || [];
  const strongest = bestBy(portfolio, (item) => item.score, "desc");
  const weakest = bestBy(portfolio, (item) => item.score, "asc");
  const biggestMove = bestBy(portfolio, (item) => Math.abs(item.fiveDayPct || 0), "desc");
  const constructive = portfolio.filter((item) => item.score > 0.7).length;
  const cautious = portfolio.filter((item) => item.score < -0.7).length;
  const cards = [
    ["Market", report.market?.backdrop || "n/a"],
    ["Tickers", String(portfolio.length)],
    ["Strongest", strongest?.symbol || "n/a"],
    ["Weakest", weakest?.symbol || "n/a"],
    ["5-day move", biggestMove ? `${biggestMove.symbol} ${formatPercent(biggestMove.fiveDayPct)}` : "n/a"]
  ];

  glanceGrid.innerHTML = cards.map(([label, value]) => `
    <div class="glance-card">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `).join("");

  portfolioCount.textContent = `${portfolio.length} tickers - ${constructive} constructive - ${cautious} cautious`;
}

function renderBriefing(report) {
  const generated = new Date(report.generatedAt);
  briefingTime.textContent = generated.toLocaleString();
  macroAnalysis.innerHTML = [
    renderAnalysisGroup("Market", report.market?.market || []),
    renderAnalysisGroup("Metals & Oil", report.commodities || []),
    renderAnalysisGroup("Bonds", report.bonds || [])
  ].join("");
  renderGlance(report);
  portfolioAnalysis.innerHTML = (report.portfolio || []).map(renderAnalysisCard).join("") || "<p class=\"hint\">Add holdings in settings to show portfolio analysis.</p>";
  setNotice(`Updated ${generated.toLocaleString()}.`, "ok");
}

async function loadSettings() {
  const [settings, portfolio] = await Promise.all([
    requestJson("/api/settings"),
    requestJson("/api/portfolio")
  ]);
  timezoneSelect.innerHTML = settings.timezoneOptions.map((option) => (
    `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`
  )).join("");
  timezoneSelect.value = settings.timezone || "America/Los_Angeles";
  applyTheme(settings.theme || "dark");
  tickerInput.value = portfolio.tickers.join(", ");
  marketSymbolsInput.value = watchlistToText(settings.marketSymbols);
  commoditySymbolsInput.value = watchlistToText(settings.commoditySymbols);
  bondSymbolsInput.value = watchlistToText(settings.bondSymbols);
  settingsStatus.textContent = "Ready";
}

async function saveSettings(event) {
  event.preventDefault();
  updateBriefing.disabled = true;
  try {
    const payload = {
      timezone: timezoneSelect.value,
      theme: document.documentElement.dataset.theme || "dark",
      marketSymbols: parseWatchlist(marketSymbolsInput.value),
      commoditySymbols: parseWatchlist(commoditySymbolsInput.value),
      bondSymbols: parseWatchlist(bondSymbolsInput.value)
    };
    await Promise.all([
      requestJson("/api/settings", { method: "POST", body: JSON.stringify(payload) }),
      requestJson("/api/portfolio", { method: "POST", body: JSON.stringify({ tickers: parseTickers(tickerInput.value) }) })
    ]);
    settingsStatus.textContent = "Saved";
    setNotice("Settings saved. Updating briefing.", "ok");
    await updateLiveBriefing();
  } catch (error) {
    setNotice(error.message, "error");
  } finally {
    updateBriefing.disabled = false;
  }
}

async function saveHeaderPreferences() {
  await requestJson("/api/settings", {
    method: "POST",
    body: JSON.stringify({
      timezone: timezoneSelect.value,
      theme: document.documentElement.dataset.theme || "dark"
    })
  });
}

async function updateLiveBriefing() {
  updateBriefing.disabled = true;
  setNotice("Updating briefing.");
  try {
    const result = await requestJson("/api/report", {
      method: "POST",
      body: JSON.stringify({ force: true })
    });
    if (result.skipped) {
      setNotice(`Skipped: ${result.reason}. Next likely trading day: ${result.nextLikelyTradingDay}.`, "ok");
      return;
    }
    renderBriefing(result.report);
  } catch (error) {
    setNotice(error.message, "error");
  } finally {
    updateBriefing.disabled = false;
  }
}

themeToggle.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  saveHeaderPreferences().catch((error) => setNotice(error.message, "error"));
});

timezoneSelect.addEventListener("change", () => {
  saveHeaderPreferences()
    .then(() => setNotice("Saved briefing timezone.", "ok"))
    .catch((error) => setNotice(error.message, "error"));
});

macroToggle.addEventListener("click", () => {
  setMacroCollapsed(!macroSection.classList.contains("is-collapsed"));
});

updateBriefing.addEventListener("click", updateLiveBriefing);
settingsForm.addEventListener("submit", saveSettings);

setMacroCollapsed(localStorage.getItem(MACRO_COLLAPSED_KEY) === "true");

loadSettings()
  .then(updateLiveBriefing)
  .catch((error) => setNotice(error.message, "error"));
