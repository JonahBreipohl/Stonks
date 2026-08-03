import { NEGATIVE_WORDS, POSITIVE_WORDS } from "./constants.js";
import { fetchText } from "./http.js";
import { decodeXml, repairMojibake } from "./utils.js";

const TOPIC_STOPWORDS = new Set([
  "stock",
  "stocks",
  "shares",
  "share",
  "market",
  "markets",
  "today",
  "says",
  "amid",
  "after",
  "before",
  "from",
  "with",
  "what",
  "that",
  "this",
  "will",
  "wall",
  "street",
  "finance",
  "yahoo",
  "reuters",
  "barron",
  "barron's",
  "inc",
  "corp"
]);

const SOURCE_PRIORITY = [
  "Reuters",
  "Associated Press",
  "AP News",
  "Bloomberg",
  "CNBC",
  "MarketWatch",
  "Wall Street Journal",
  "Financial Times",
  "Barron's",
  "Yahoo Finance",
  "Investing.com",
  "The Motley Fool",
  "Seeking Alpha"
];

const DETAIL_PATTERNS = [
  { pattern: /\b(beat|beats|miss|misses|raises|raised|cuts|cut|guidance|forecast|outlook|earnings|revenue|profit|margin|sales)\b/i, label: "earnings or guidance" },
  { pattern: /\b(upgrade|upgraded|downgrade|downgraded|price target|rating|analyst)\b/i, label: "analyst action" },
  { pattern: /\b(launch|launches|deal|partnership|contract|acquisition|merger|buyback|dividend|approval|approved)\b/i, label: "company action" },
  { pattern: /\b(lawsuit|probe|investigation|recall|delay|warning|layoffs|tariff|regulator|regulatory)\b/i, label: "risk headline" },
  { pattern: /\b(AI|chip|semiconductor|cloud|oil|gold|silver|rates|treasury|inflation|demand|supply)\b/i, label: "macro or sector driver" }
];

function sourcePriority(source = "") {
  const normalized = source.toLowerCase();
  const index = SOURCE_PRIORITY.findIndex((candidate) => normalized.includes(candidate.toLowerCase()));
  return index === -1 ? SOURCE_PRIORITY.length : index;
}

function parsedDate(item) {
  const time = Date.parse(item.pubDate || "");
  return Number.isFinite(time) ? time : 0;
}

function newsRank(a, b) {
  const sourceDelta = sourcePriority(a.source) - sourcePriority(b.source);
  if (sourceDelta !== 0) return sourceDelta;
  return parsedDate(b) - parsedDate(a);
}

export function scoreNews(items) {
  let score = 0;
  const hits = [];
  for (const item of items) {
    const text = `${item.title} ${item.source}`.toLowerCase();
    const words = new Set(text.match(/[a-z]+/g) || []);
    const positives = POSITIVE_WORDS.filter((word) => words.has(word));
    const negatives = NEGATIVE_WORDS.filter((word) => words.has(word));
    if (positives.length) {
      score += Math.min(1, positives.length * 0.35);
      hits.push(...positives.slice(0, 2));
    }
    if (negatives.length) {
      score -= Math.min(1, negatives.length * 0.35);
      hits.push(...negatives.slice(0, 2));
    }
  }
  return { score: Math.max(-2, Math.min(2, score)), hits: [...new Set(hits)].slice(0, 6) };
}

function classifyHeadline(title = "") {
  return DETAIL_PATTERNS.find((item) => item.pattern.test(title))?.label || "fresh headline";
}

function formatHeadlineDate(item) {
  const time = parsedDate(item);
  if (!time) return "recently";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(time));
}

function summarizeKeyDetails(items) {
  return items.slice(0, 5).map((item) => {
    const category = classifyHeadline(item.title);
    return `${item.source} (${formatHeadlineDate(item)}) flagged ${category}: ${item.title}`;
  });
}

function extractTopics(items) {
  const counts = new Map();
  for (const item of items) {
    for (const raw of item.title.toLowerCase().match(/[a-z][a-z0-9'-]{3,}/g) || []) {
      const word = raw.replace(/'s$/, "");
      if (TOPIC_STOPWORDS.has(word)) continue;
      counts.set(word, (counts.get(word) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word);
}

export function summarizeNews(items, subject = "this name") {
  const cleanItems = (items || []).filter((item) => item.title && item.source !== "System");
  if (!cleanItems.length) {
    return {
      tone: "Limited",
      summary: `No reliable fresh headlines were found for ${subject}. Treat the technical setup as the primary signal until news flow improves.`,
      topics: [],
      keyItems: []
    };
  }

  const rankedItems = [...cleanItems].sort(newsRank);
  const signal = scoreNews(rankedItems);
  const tone = signal.score > 0.5 ? "Positive" : signal.score < -0.5 ? "Negative" : "Mixed";
  const topics = extractTopics(rankedItems);
  const sourceCount = new Set(rankedItems.map((item) => item.source)).size;
  const topicText = topics.length ? `Recurring themes include ${topics.join(", ")}.` : "Headlines are varied without one dominant theme.";
  const sourceText = rankedItems.slice(0, 3).map((item) => item.source).join(", ");
  const summary = `${tone} headline tone across ${cleanItems.length} recent items from ${sourceCount} sources, led by ${sourceText}. ${topicText}`;

  return {
    tone,
    summary,
    topics,
    details: summarizeKeyDetails(rankedItems),
    keyItems: rankedItems.slice(0, 5)
  };
}

export async function fetchNews(query, limit = 6, lookbackDays = 2) {
  const safeLimit = Math.min(Math.max(Math.trunc(Number(limit)) || 0, 0), 20);
  const safeLookbackDays = Math.min(Math.max(Math.trunc(Number(lookbackDays)) || 1, 1), 30);
  if (safeLimit === 0) return [];
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:${safeLookbackDays}d`)}&hl=en-US&gl=US&ceid=US:en`;
  try {
    const xml = await fetchText(url);
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((match) => {
      const block = match[1];
      const title = repairMojibake(decodeXml(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || ""));
      const link = decodeXml(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || "");
      const pubDate = decodeXml(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || "");
      const source = repairMojibake(decodeXml(block.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] || "Google News"));
      return { title, link, pubDate, source };
    });
    return items.filter((item) => item.title && item.link).slice(0, safeLimit);
  } catch (error) {
    return [{ title: `News fetch failed: ${error.message}`, link: "", pubDate: "", source: "System" }];
  }
}
