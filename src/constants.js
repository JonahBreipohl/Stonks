export const DEFAULT_SETTINGS = {
  reportTimeLocal: "06:10",
  timezone: "America/Los_Angeles",
  timezoneNote: "California/Pacific time is the default. Windows Task Scheduler still runs at the selected local clock time.",
  timezoneOptions: [
    { value: "America/Los_Angeles", label: "California / Pacific" },
    { value: "America/Denver", label: "Mountain" },
    { value: "America/Chicago", label: "Central" },
    { value: "America/New_York", label: "Eastern" },
    { value: "UTC", label: "UTC" }
  ],
  marketSymbols: [
    { symbol: "^GSPC", name: "S&P 500" },
    { symbol: "^IXIC", name: "Nasdaq Composite" },
    { symbol: "^DJI", name: "Dow Jones Industrial Average" },
    { symbol: "IWM", name: "Russell 2000 ETF" },
    { symbol: "^VIX", name: "Cboe Volatility Index" }
  ],
  commoditySymbols: [
    { symbol: "GC=F", name: "Gold futures", newsQuery: "gold futures commodities" },
    { symbol: "SI=F", name: "Silver futures", newsQuery: "silver futures commodities" },
    { symbol: "CL=F", name: "WTI crude oil futures", newsQuery: "crude oil futures WTI energy" }
  ],
  bondSymbols: [
    { symbol: "^TNX", name: "10-year Treasury yield", newsQuery: "10 year Treasury yield bonds" },
    { symbol: "^TYX", name: "30-year Treasury yield", newsQuery: "30 year Treasury yield bonds" },
    { symbol: "TLT", name: "20+ Year Treasury Bond ETF", newsQuery: "TLT Treasury bond ETF" }
  ],
  theme: "dark",
  newsLookbackDays: 2,
  maxNewsPerTicker: 6,
  skipNonTradingDays: true
};

export const POSITIVE_WORDS = [
  "beats",
  "beat",
  "raises",
  "raised",
  "upgrade",
  "upgraded",
  "surges",
  "jumps",
  "rallies",
  "record",
  "approval",
  "approved",
  "buyback",
  "partnership",
  "launches",
  "growth",
  "profit",
  "bullish",
  "outperform",
  "strong"
];

export const NEGATIVE_WORDS = [
  "misses",
  "miss",
  "cuts",
  "cut",
  "downgrade",
  "downgraded",
  "falls",
  "drops",
  "slumps",
  "lawsuit",
  "probe",
  "investigation",
  "recall",
  "delay",
  "warning",
  "weak",
  "bearish",
  "underperform",
  "loss",
  "layoffs"
];
