# Stock Pre-market Briefing

Local dashboard and scheduled analysis runner for a daily pre-market portfolio overview.

## What it does

- Stores your current holdings as ticker symbols in `config/portfolio.json`.
- Generates a live briefing for the dashboard without saving report files.
- Pulls market chart data from Yahoo Finance's public chart endpoint.
- Pulls recent headlines from Google News RSS.
- Scores each stock with a transparent heuristic using last/previous-close movement, 5-day and 1-month trend, price vs. 20-day average, unusual volume, and headline keyword tone.
- Includes market, metals, oil, bond, and portfolio trend analysis from `config/settings.json`.
- Can run automatically through Windows Task Scheduler before each weekday market open.

This is not financial advice. Treat the output as a morning checklist, not a trading signal.

The web server listens on `127.0.0.1` by default so portfolio settings are not exposed to other devices on the network. Set `HOST` explicitly only if you intend to change that behavior.

## Run the dashboard

From PowerShell in this folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start_app.ps1
```

Then open:

```text
http://localhost:4173
```

The dashboard lets you edit holdings, update the live briefing manually, and choose the briefing timezone. California/Pacific is the default.

## Run briefing analysis from the command line

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\run_premarket.ps1 -Force -OpenReport
```

Without `-Force`, the script skips weekends and major U.S. market holidays. `-OpenReport` opens the dashboard.

## Install the automatic weekday run

For U.S. Pacific time, 6:10 AM is shortly before the 6:30 AM regular market open:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install_scheduled_task.ps1 -Time "06:10"
```

For Eastern time, use something like:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install_scheduled_task.ps1 -Time "09:10"
```

The scheduled task is named `Stock Premarket Briefing`. It writes logs to `logs/`.

## Customize

Edit `config/settings.json` to change:

- `marketSymbols`: index/ETF symbols for the market overview.
- `commoditySymbols`: gold, silver, and oil symbols for macro analysis.
- `bondSymbols`: Treasury yield and bond symbols for macro analysis.
- `timezone`: briefing display timezone. Defaults to `America/Los_Angeles`.
- `newsLookbackDays`: how far back the RSS headline search looks.
- `maxNewsPerTicker`: how many headlines appear for each holding.
- `skipNonTradingDays`: whether scheduled runs skip weekends and major holidays.

## Runtime notes

The scripts use `node` from your PATH if available. If not, they try the bundled Codex Node runtime at:

```text
%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe
```

Install Node.js 18+ if you want this to run independently of Codex.

## Verify the project

Run the built-in checks before committing changes:

```powershell
npm run check
npm test
```

The project intentionally has no runtime package dependencies.

To exercise the live Yahoo Finance and Google News integrations as well, run `npm run smoke:live` while online.

## Accuracy notes

The 5-day metric is based on Yahoo's 5-day chart window when intraday data is available, with a daily-bar fallback. The briefing includes the basis beside each stock so the number is auditable. The one-month trend uses daily bars from Yahoo's 1-month chart.
