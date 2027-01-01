const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const MODEL = process.env.AI_MODEL || process.env.ANIPATHI_MODEL || "qwen";
const LLAMA_URL = process.env.LLAMA_URL || "http://127.0.0.1:8080";
const CLOUD_AI_ENDPOINT = String(process.env.AI_ENDPOINT || "").trim();
const CLOUD_AI_API_KEY = String(process.env.AI_API_KEY || "").trim();
const CLOUD_VISION_MODEL = String(
  process.env.VISION_MODEL || "qwen/qwen3.8-27b"
).trim();
const CEREBRAS_API_KEY = String(process.env.CEREBRAS_API_KEY || "").trim();
const CEREBRAS_MODEL = String(process.env.CEREBRAS_MODEL || "llama-3.3-70b").trim();
const OPENROUTER_API_KEY = String(process.env.OPENROUTER_API_KEY || "").trim();
const OPENROUTER_MODEL = String(
  process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free"
).trim();
const GEMINI_API_KEY = String(process.env.GEMINI_API_KEY || "").trim();
const GEMINI_MODEL = String(process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();
const MISTRAL_API_KEY = String(process.env.MISTRAL_API_KEY || "").trim();
const MISTRAL_MODEL = String(process.env.MISTRAL_MODEL || "mistral-small-latest").trim();
const NVIDIA_API_KEY = String(process.env.NVIDIA_API_KEY || "").trim();
const NVIDIA_MODEL = String(process.env.NVIDIA_MODEL || "meta/llama-3.3-70b-instruct").trim();
const HF_API_KEY = String(process.env.HF_API_KEY || "").trim();
const HF_MODEL = String(process.env.HF_MODEL || "meta-llama/Llama-3.3-70B-Instruct").trim();
// Paired specialist models via Hugging Face Inference Providers (enabled by default; override anytime on Render)
const ENABLE_CODE_MODE = !/^false$/i.test(String(process.env.ENABLE_CODE_MODE || "true"));
const ENABLE_REASONING_MODE = !/^false$/i.test(String(process.env.ENABLE_REASONING_MODE || "true"));
const ENABLE_IMAGE_GEN = /^true$/i.test(String(process.env.ENABLE_IMAGE_GEN || ""));
const HF_CODE_MODEL = String(process.env.CODE_MODEL || "deepseek-ai/DeepSeek-V4.1-Flash").trim();
const HF_REASONING_MODEL = String(process.env.REASONING_MODEL || "deepseek-ai/DeepSeek-V4.1-Flash").trim();
const HF_IMAGE_GEN_MODEL = String(
  process.env.IMAGE_GEN_MODEL || "black-forest-labs/FLUX.1-schnell"
).trim();
const TAVILY_API_KEY = String(process.env.TAVILY_API_KEY || "").trim();
const SERPER_API_KEY = String(process.env.SERPER_API_KEY || "").trim();
const CLOUDFLARE_ACCOUNT_ID = String(process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
const CLOUDFLARE_API_TOKEN = String(process.env.CLOUDFLARE_API_TOKEN || "").trim();
const CF_IMAGE_MODEL = String(
  process.env.CF_IMAGE_MODEL || "@cf/black-forest-labs/flux-1-schnell"
).trim();
const DAILY_MESSAGE_LIMIT = Math.max(1, Number(process.env.DAILY_MESSAGE_LIMIT || 50));
const WEEKLY_MESSAGE_LIMIT = Math.max(1, Number(process.env.WEEKLY_MESSAGE_LIMIT || 350));
const DAILY_IMAGE_LIMIT = Math.max(1, Number(process.env.DAILY_IMAGE_LIMIT || 5));
const OWNER_EMAILS = new Set(
  String(process.env.OWNER_EMAILS || "atechracers@gmail.com,anantakm01@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);
const FIREBASE_WEB_API_KEY = String(
  process.env.FIREBASE_WEB_API_KEY || "AIzaSyAPGjkeoomCiDNCcqpc-O1dH1kXkiEVLwA"
).trim();
const ownerTokenCache = new Map();

async function getVerifiedEmailFromRequest(req) {
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.startsWith("Bearer ")) return "";
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 40) return "";
  const cached = ownerTokenCache.get(idToken);
  if (cached && cached.exp > Date.now()) return cached.email;
  try {
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000)
      }
    );
    if (!r.ok) return "";
    const d = await r.json();
    const email = String(d?.users?.[0]?.email || "").trim().toLowerCase();
    if (!email) return "";
    if (ownerTokenCache.size > 500) ownerTokenCache.clear();
    ownerTokenCache.set(idToken, { email, exp: Date.now() + 5 * 60 * 1000 });
    return email;
  } catch {
    return "";
  }
}

async function isVerifiedOwnerRequest(req) {
  const email = await getVerifiedEmailFromRequest(req);
  return Boolean(email && OWNER_EMAILS.has(email));
}

function getMapTodayTotal(map) {
  const today = new Date().toISOString().slice(0, 10);
  let total = 0;
  for (const [k, v] of map.entries()) {
    if (k.startsWith(today)) total += Number(v || 0);
  }
  return total;
}
const dailyUsageMap = new Map();
const weeklyUsageMap = new Map();
const dailyImageUsageMap = new Map();

function checkMapDailyLimit(req, map, limit) {
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "anon")
    .split(",")[0]
    .trim();
  const today = new Date().toISOString().slice(0, 10);
  const key = `${today}|${ip}`;
  const count = map.get(key) || 0;
  if (count >= limit) {
    return { allowed: false, used: count, limit, remaining: 0 };
  }
  const used = count + 1;
  map.set(key, used);
  if (map.size > 5000) {
    for (const k of map.keys()) {
      if (!k.startsWith(today)) map.delete(k);
    }
  }
  return { allowed: true, used, limit, remaining: Math.max(0, limit - used) };
}

function getIsoWeekKey() {
  const d = new Date();
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function checkWeeklyLimit(req) {
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "anon")
    .split(",")[0]
    .trim();
  const wk = getIsoWeekKey();
  const key = `${wk}|${ip}`;
  const count = weeklyUsageMap.get(key) || 0;
  if (count >= WEEKLY_MESSAGE_LIMIT) {
    return { allowed: false, used: count, limit: WEEKLY_MESSAGE_LIMIT, remaining: 0 };
  }
  const used = count + 1;
  weeklyUsageMap.set(key, used);
  if (weeklyUsageMap.size > 5000) {
    for (const k of weeklyUsageMap.keys()) {
      if (!k.startsWith(wk)) weeklyUsageMap.delete(k);
    }
  }
  return { allowed: true, used, limit: WEEKLY_MESSAGE_LIMIT, remaining: Math.max(0, WEEKLY_MESSAGE_LIMIT - used) };
}

function checkDailyLimit(req) {
  return checkMapDailyLimit(req, dailyUsageMap, DAILY_MESSAGE_LIMIT);
}

function checkDailyImageLimit(req) {
  return checkMapDailyLimit(req, dailyImageUsageMap, DAILY_IMAGE_LIMIT);
}
const ALLOWED_ORIGINS = new Set(
  String(
    process.env.ALLOWED_ORIGINS ||
      "https://anipathi.web.app,https://anipathi.firebaseapp.com,http://localhost:3000,http://127.0.0.1:3000"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
);

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "anipathi.json");

// Ephemeral (guest) sessions stay strictly in memory and are never written to disk
const ephemeralSessions = new Map();

fs.mkdirSync(DATA_DIR, { recursive: true });

if (!fs.existsSync(DB_FILE)) {
  fs.writeFileSync(
    DB_FILE,
    JSON.stringify(
      {
        conversations: [],
        memories: [],
        settings: {
          language: "auto",
          autoMemory: true
        }
      },
      null,
      2
    )
  );
}

// --------------------------------------------------
// DATABASE (SIGNED-IN PERSISTENT STORAGE ONLY)
// --------------------------------------------------

function readDB() {
  try {
    const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    db.conversations ||= [];
    db.memories ||= [];
    db.settings ||= {
      language: "auto",
      autoMemory: true
    };
    return db;
  } catch (error) {
    console.error("Database read error:", error.message);
    return {
      conversations: [],
      memories: [],
      settings: {
        language: "auto",
        autoMemory: true
      }
    };
  }
}

function writeDB(db) {
  const temp = DB_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(db, null, 2));
  fs.renameSync(temp, DB_FILE);
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

function getConversation(db, id) {
  return db.conversations.find((item) => item.id === id);
}

// --------------------------------------------------
// HTTP HELPERS
// --------------------------------------------------

function getCorsHeaders(req) {
  const origin = req?.headers?.origin || "";
  if (!origin) return {};
  if (ALLOWED_ORIGINS.has(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Expose-Headers": "X-RateLimit-Limit,X-RateLimit-Used,X-RateLimit-Remaining",
      "Vary": "Origin"
    };
  }
  return {};
}

function send(res, status, data, type = "application/json", req = null) {
  if (res.headersSent || res.destroyed) return;

  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...getCorsHeaders(req)
  });

  res.end(type === "application/json" ? JSON.stringify(data) : data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";

    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 20_000_000) {
        reject(new Error("Request is too large (max 20 MB)."));
        req.destroy();
      }
    });

    req.on("end", () => {
      try {
        resolve(JSON.parse(raw || "{}"));
      } catch {
        reject(new Error("Invalid JSON request."));
      }
    });

    req.on("error", reject);
  });
}

// --------------------------------------------------
// WEB SEARCH HELPER (FAST, CACHED, NO-KEY PUBLIC APIS)
// --------------------------------------------------

const searchCache = new Map();
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unwrapDdgUrl(rawHref) {
  const href = String(rawHref || "").trim();
  if (!href) return "";
  try {
    const u = href.startsWith("//")
      ? new URL(`https:${href}`)
      : new URL(href, "https://duckduckgo.com");
    const uddg = u.searchParams.get("uddg");
    if (uddg) return decodeURIComponent(uddg);
    return u.toString();
  } catch {
    return href;
  }
}

async function performWebSearch(query) {
  const cleanQuery = String(query || "")
    .replace(/^(?:yo|hey|hi|bro|please|pls|can you|could you|tell me|tell|what(?:'s| is)|give me|give|find|search|check|show me)\s+/gi, "")
    .replace(/^(?:yo|hey|hi|bro|please|pls|can you|could you|tell me|tell|what(?:'s| is)|give me|give|find|search|check|show me)\s+/gi, "")
    .trim()
    .slice(0, 220);
  if (!cleanQuery) return [];

  const cacheKey = cleanQuery.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < SEARCH_CACHE_TTL_MS) {
    return cached.results;
  }

  const results = [];
  const seenUrls = new Set();

  function getDomainName(rawUrl) {
    try {
      const host = new URL(rawUrl).hostname.replace(/^www\./i, "");
      const root = host.split(".")[0] || host;
      return root.charAt(0).toUpperCase() + root.slice(1);
    } catch {
      return "";
    }
  }

  function addResult(title, url, snippet, site = "", siteUrl = "") {
    if (!url || seenUrls.has(url) || results.length >= 5) return;
    if (!/^https?:\/\//i.test(url)) return;
    seenUrls.add(url);
    const cleanSiteUrl = siteUrl && /^https?:\/\//i.test(siteUrl) ? siteUrl : url;
    const cleanSite = decodeHtmlEntities(site || getDomainName(cleanSiteUrl)).slice(0, 32);
    results.push({
      title: decodeHtmlEntities(title || url).slice(0, 120),
      url: String(url).trim(),
      snippet: decodeHtmlEntities(snippet || "").slice(0, 320),
      site: cleanSite,
      siteUrl: String(cleanSiteUrl).trim()
    });
  }

  // 0a) Tavily AI Search (best live extracted facts for LLMs — 1,000 free/month)
  if (TAVILY_API_KEY) {
    try {
      const res = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: TAVILY_API_KEY,
          query: cleanQuery,
          search_depth: "basic",
          include_answer: true,
          max_results: 5
        }),
        signal: AbortSignal.timeout(2200)
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.answer) {
          addResult("Live Summary", "https://tavily.com", data.answer, "Tavily", "https://tavily.com");
        }
        for (const r of data?.results || []) {
          if (r?.url) addResult(r.title || r.url, r.url, r.content || "");
        }
        if (results.length > 0) {
          const finalTavily = results.slice(0, 5);
          searchCache.set(cacheKey, { ts: Date.now(), results: finalTavily });
          return finalTavily;
        }
      }
    } catch {
      // Fall through to Serper / DDG
    }
  }

  // 0b) Serper.dev Google Search (2,500 free Google searches with Knowledge Graph + Answer Box)
  if (SERPER_API_KEY) {
    try {
      const res = await fetch("https://google.serper.dev/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": SERPER_API_KEY
        },
        body: JSON.stringify({ q: cleanQuery, num: 5 }),
        signal: AbortSignal.timeout(2000)
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.answerBox?.answer || data?.answerBox?.snippet) {
          addResult(
            data.answerBox.title || cleanQuery,
            data.answerBox.link || "https://www.google.com",
            data.answerBox.answer || data.answerBox.snippet,
            "Google",
            data.answerBox.link || "https://www.google.com"
          );
        }
        if (data?.knowledgeGraph?.description) {
          addResult(
            data.knowledgeGraph.title || cleanQuery,
            data.knowledgeGraph.website || "https://www.google.com",
            data.knowledgeGraph.description,
            "Google",
            data.knowledgeGraph.website || "https://www.google.com"
          );
        }
        for (const r of data?.organic || []) {
          if (r?.link) addResult(r.title || r.link, r.link, r.snippet || "");
        }
        if (results.length > 0) {
          const finalSerper = results.slice(0, 5);
          searchCache.set(cacheKey, { ts: Date.now(), results: finalSerper });
          return finalSerper;
        }
      }
    } catch {
      // Fall through to DDG
    }
  }

  // 1) Real DuckDuckGo HTML web search (works for live facts, net worth, typos, prices)
  const ddgHtmlTask = (async () => {
    try {
      const apiUrl =
        "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(cleanQuery);
      const res = await fetch(apiUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9"
        },
        signal: AbortSignal.timeout(1800)
      });
      if (!res.ok) return;
      const html = await res.text();
      const blocks = html.split(/class="result\s+results_links/i).slice(1, 8);
      for (const block of blocks) {
        const titleMatch = block.match(
          /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i
        );
        const snippetMatch = block.match(
          /class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/i
        );
        if (!titleMatch) continue;
        const url = unwrapDdgUrl(titleMatch[1]);
        const title = decodeHtmlEntities(titleMatch[2]);
        const snippet = decodeHtmlEntities(snippetMatch ? snippetMatch[1] : "");
        if (title && url) addResult(title, url, snippet);
      }
    } catch {
      // Fall through to News RSS / Wikipedia
    }
  })();

  // 2) Google News RSS (very reliable from Render cloud IPs for recent news & live numbers)
  const newsTask = (async () => {
    try {
      const apiUrl =
        "https://news.google.com/rss/search?q=" +
        encodeURIComponent(cleanQuery) +
        "&hl=en-US&gl=US&ceid=US:en";
      const res = await fetch(apiUrl, {
        headers: { "User-Agent": "Anipathi/1.1" },
        signal: AbortSignal.timeout(1800)
      });
      if (!res.ok) return;
      const xml = await res.text();
      const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
      for (const item of items.slice(0, 4)) {
        const rawTitle = item.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "";
        const link = item.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "";
        const desc = item.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "";
        const pubDate = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || "";
        const sourceMatch = item.match(/<source(?:\s+url="([^"]+)")?[^>]*>([\s\S]*?)<\/source>/i);
        const siteUrl = sourceMatch?.[1] || "";
        const siteName = sourceMatch?.[2] || "";
        const title = decodeHtmlEntities(rawTitle).replace(/\s+-\s+[^-]+$/, "").trim() || rawTitle;
        if (!title || !link) continue;
        const snippet = `${pubDate ? pubDate.slice(0, 16) + " — " : ""}${decodeHtmlEntities(desc || title)}`;
        addResult(title, link.trim(), snippet, siteName, siteUrl);
      }
    } catch {
      // Ignore network errors cleanly
    }
  })();

  // 3) DuckDuckGo Instant Answer + Wikipedia fallback
  const ddgApiTask = (async () => {
    try {
      const apiUrl =
        "https://api.duckduckgo.com/?q=" +
        encodeURIComponent(cleanQuery) +
        "&format=json&no_html=1&skip_disambig=1";
      const res = await fetch(apiUrl, {
        headers: { "User-Agent": "Anipathi/1.1" },
        signal: AbortSignal.timeout(2000)
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.AbstractText && data?.AbstractURL) {
        addResult(data.Heading || cleanQuery, data.AbstractURL, data.AbstractText);
      }
    } catch {
      // Ignore
    }
  })();

  // Return fast as soon as the first provider returns >=2 hits (target: 3-4s total reply)
  await Promise.race([
    Promise.allSettled([ddgHtmlTask, newsTask, ddgApiTask]),
    (async () => {
      await Promise.race([ddgHtmlTask, newsTask]);
      if (results.length >= 2) return;
      await Promise.allSettled([ddgHtmlTask, newsTask, ddgApiTask]);
    })()
  ]);

  if (results.length === 0) {
    try {
      const apiUrl =
        "https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrlimit=3&prop=extracts&exintro=1&explaintext=1&exchars=260&format=json&gsrsearch=" +
        encodeURIComponent(cleanQuery);
      const res = await fetch(apiUrl, {
        headers: { "User-Agent": "Anipathi/1.1" },
        signal: AbortSignal.timeout(2500)
      });
      if (res.ok) {
        const data = await res.json();
        const pages = Object.values(data?.query?.pages || {}).sort(
          (a, b) => (a.index || 0) - (b.index || 0)
        );
        for (const page of pages) {
          const title = String(page.title || "").trim();
          const snippet = String(page.extract || "").replace(/\s+/g, " ").trim();
          if (!title || !snippet) continue;
          const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(
            title.replace(/ /g, "_")
          )}`;
          addResult(title, url, snippet);
        }
      }
    } catch {
      // Ignore
    }
  }

  const finalResults = results.slice(0, 5);
  if (finalResults.length > 0) {
    searchCache.set(cacheKey, { ts: Date.now(), results: finalResults });
    if (searchCache.size > 100) {
      const oldestKey = searchCache.keys().next().value;
      searchCache.delete(oldestKey);
    }
  }
  return finalResults;
}

// --------------------------------------------------
// ANIPATHI 1.0 STREAMING CHAT PROXY (TEXT + IMAGES)
// --------------------------------------------------

function resolveEndpointUrl(rawEndpoint) {
  const fallback = `${LLAMA_URL.replace(/\/+$/, "")}/v1/chat/completions`;
  const candidate = String(rawEndpoint || "").trim() || fallback;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("Invalid endpoint URL in Settings.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Endpoint URL must start with http:// or https://");
  }
  return parsed.toString();
}

function getOriginUrl(urlString) {
  try {
    return new URL(urlString).origin;
  } catch {
    return "";
  }
}

async function fetchModelsFromOrigin(origin) {
  if (!origin) return [];
  try {
    const res = await fetch(`${origin}/v1/models`, {
      signal: AbortSignal.timeout(2500)
    });
    if (res.ok) {
      const data = await res.json();
      return (data?.data || []).map((m) => String(m?.id || "")).filter(Boolean);
    }
  } catch {
    // Fall through
  }
  try {
    const res = await fetch(`${origin}/api/tags`, {
      signal: AbortSignal.timeout(2500)
    });
    if (res.ok) {
      const data = await res.json();
      return (data?.models || []).map((m) => String(m?.name || "")).filter(Boolean);
    }
  } catch {
    // Ignore unreachable server
  }
  return [];
}

function pickBestQwenModel(models, requested) {
  const req = String(requested || "").trim();
  if (req && req.toLowerCase() !== "qwen" && req.toLowerCase() !== "auto") {
    return req;
  }
  if (!models.length) return req || MODEL || "qwen";
  const lower = (s) => s.toLowerCase();
  return (
    models.find((m) => lower(m).includes("qwen3.5")) ||
    models.find((m) => lower(m).includes("qwen3")) ||
    models.find((m) => lower(m).includes("qwen")) ||
    models[0]
  );
}

const targetCache = new Map();
const TARGET_CACHE_TTL_MS = 60 * 1000;

async function probeEndpoint(rawEndpoint) {
  const candidate = resolveEndpointUrl(rawEndpoint);
  const origin = getOriginUrl(candidate);
  let available = false;
  let models = [];

  if (origin.includes(":11434")) {
    try {
      const res = await fetch(`${origin}/api/tags`, { signal: AbortSignal.timeout(900) });
      if (res.ok) {
        const data = await res.json();
        models = (data?.models || []).map((m) => String(m?.name || "")).filter(Boolean);
        available = true;
      }
    } catch {
      // Not reachable
    }
  } else {
    const [healthOk, fetchedModels] = await Promise.all([
      fetch(`${origin}/health`, { signal: AbortSignal.timeout(700) })
        .then((r) => r.ok)
        .catch(() => false),
      fetchModelsFromOrigin(origin)
    ]);
    models = fetchedModels;
    available = healthOk || models.length > 0;
  }

  return {
    available,
    endpoint: candidate,
    origin,
    models,
    selectedModel: pickBestQwenModel(models, MODEL)
  };
}

async function resolveActiveTarget(rawEndpoint, requestedModel) {
  const primaryUrl = resolveEndpointUrl(rawEndpoint);
  const cacheKey = `${primaryUrl}|${String(requestedModel || "")}`;
  const cached = targetCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < TARGET_CACHE_TTL_MS) {
    return cached.value;
  }

  const isDefaultLocal8080 =
    primaryUrl.startsWith("http://127.0.0.1:8080/") ||
    primaryUrl.startsWith("http://localhost:8080/");
  const primaryProbe = await probeEndpoint(primaryUrl);

  let resolved;
  if (primaryProbe.available) {
    resolved = {
      targetUrl: primaryUrl,
      model: pickBestQwenModel(primaryProbe.models, requestedModel),
      models: primaryProbe.models
    };
  } else if (isDefaultLocal8080) {
    const ollamaUrl = "http://127.0.0.1:11434/v1/chat/completions";
    const ollamaProbe = await probeEndpoint(ollamaUrl);
    if (ollamaProbe.available) {
      resolved = {
        targetUrl: ollamaUrl,
        model: pickBestQwenModel(ollamaProbe.models, requestedModel),
        models: ollamaProbe.models
      };
    }
  }

  if (resolved) {
    targetCache.set(cacheKey, { ts: Date.now(), value: resolved });
    return resolved;
  }

  return {
    targetUrl: primaryUrl,
    model: pickBestQwenModel([], requestedModel),
    models: []
  };
}

function toOllamaMessages(openAiMessages) {
  return (openAiMessages || []).map((msg) => {
    if (typeof msg.content === "string") {
      return { role: msg.role, content: msg.content };
    }
    if (Array.isArray(msg.content)) {
      const textParts = [];
      const images = [];
      for (const part of msg.content) {
        if (part?.type === "text" && part.text) textParts.push(part.text);
        if (part?.type === "image_url" && part.image_url?.url) {
          const url = String(part.image_url.url);
          const b64Idx = url.indexOf("base64,");
          images.push(b64Idx >= 0 ? url.slice(b64Idx + 7) : url);
        }
      }
      const out = { role: msg.role, content: textParts.join("\n") };
      if (images.length > 0) out.images = images;
      return out;
    }
    return { role: msg.role, content: String(msg.content || "") };
  });
}

async function streamOllamaNative(req, res, targetUrl, selectedModel, body, controller, getDisconnected) {
  const origin = getOriginUrl(targetUrl);
  const wantsStream = body.stream !== false;
  const payload = {
    model: selectedModel,
    messages: toOllamaMessages(body.messages),
    stream: wantsStream,
    think: Boolean(body.enableThinking),
    keep_alive: "15m",
    options: {
      temperature: typeof body.temperature === "number" ? body.temperature : 0.65
    }
  };

  let upstream = await fetch(`${origin}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: controller.signal
  });

  // Older Ollama versions reject `think` field — retry without it cleanly
  if (upstream.status === 400) {
    delete payload.think;
    upstream = await fetch(`${origin}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
  }

  if (!upstream.ok) {
    const errText = await upstream.text().catch(() => "");
    return send(res, upstream.status, {
      error: `Ollama returned HTTP ${upstream.status}. ${errText.slice(0, 200)}`
    });
  }

  if (!wantsStream) {
    const data = await upstream.json();
    return send(res, 200, {
      choices: [
        {
          message: {
            role: "assistant",
            content: data?.message?.content || "",
            reasoning_content: data?.message?.thinking || ""
          }
        }
      ]
    });
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no"
  });

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done || getDisconnected() || res.destroyed) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed);
          const delta = {};
          if (parsed?.message?.thinking) delta.reasoning_content = parsed.message.thinking;
          if (parsed?.message?.content) delta.content = parsed.message.content;
          if (delta.content || delta.reasoning_content) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`);
          }
          if (parsed.done) {
            res.write("data: [DONE]\n\n");
          }
        } catch {
          // Skip partial JSON line
        }
      }
    }
  } finally {
    reader.releaseLock();
    if (!res.writableEnded && !res.destroyed) {
      res.write("data: [DONE]\n\n");
      res.end();
    }
  }
}

function messagesContainImages(messages) {
  return (messages || []).some(
    (msg) =>
      Array.isArray(msg?.content) &&
      msg.content.some((part) => part?.type === "image_url" && part?.image_url?.url)
  );
}

function flattenTextOnlyMessages(messages) {
  return (messages || []).map((msg) => {
    if (typeof msg?.content === "string") return msg;
    if (Array.isArray(msg?.content)) {
      const text = msg.content
        .filter((p) => p?.type === "text" && p.text)
        .map((p) => p.text)
        .join("\n");
      return { ...msg, content: text || "" };
    }
    return { ...msg, content: String(msg?.content || "") };
  });
}

function detectCodingPrompt(messages) {
  const lastUser = [...(messages || [])].reverse().find((m) => m?.role === "user");
  const text =
    typeof lastUser?.content === "string"
      ? lastUser.content
      : Array.isArray(lastUser?.content)
        ? lastUser.content.map((p) => p?.text || "").join(" ")
        : "";
  return /\b(?:code|coding|program|function|script|debug|bug|error|python|javascript|typescript|html|css|sql|java|c\+\+|react|node\.?js|api|regex|algorithm|refactor|compile)\b/i.test(
    text
  );
}

async function handleAnipathiChat(req, res, body) {
  const isOwner = await isVerifiedOwnerRequest(req);
  let quota = null;
  if (CLOUD_AI_ENDPOINT && !isOwner) {
    quota = checkDailyLimit(req);
    if (!quota.allowed) {
      return send(res, 429, {
        code: "LIMIT_REACHED",
        limitType: "daily",
        error: "You've reached 100% of your daily usage limit. Please come back tomorrow."
      });
    }
    const weeklyQuota = checkWeeklyLimit(req);
    if (!weeklyQuota.allowed) {
      return send(res, 429, {
        code: "LIMIT_REACHED",
        limitType: "weekly",
        error: "You've reached 100% of your weekly usage limit. Please check back once your limit resets."
      });
    }
  }
  const quotaHeaders = isOwner
    ? { "X-Anipathi-Owner": "1" }
    : quota
      ? {
          "X-RateLimit-Limit": String(quota.limit),
          "X-RateLimit-Used": String(quota.used),
          "X-RateLimit-Remaining": String(quota.remaining)
        }
      : {};
  let targetUrl;
  let selectedModel;
  let cacheKey = "";
  const hasImages = messagesContainImages(body.messages);
  let useHfSpecialKey = false;

  // If server-side Cloud AI env vars are set (Render deployment), use them securely.
  // Task-based model pairing:
  // - Images (Lens)       -> Groq vision model (same AI_API_KEY)
  // - Coding (Forge 1.3)  -> HF Qwen2.5-Coder-32B (when ENABLE_CODE_MODE=true + HF_API_KEY)
  // - Reasoning (1.3)     -> HF DeepSeek-R1 (when ENABLE_REASONING_MODE=true + HF_API_KEY)
  // - Chat & Language     -> Groq primary + 6-provider failover
  if (CLOUD_AI_ENDPOINT) {
    try {
      if (hasImages) {
        targetUrl = resolveEndpointUrl(CLOUD_AI_ENDPOINT);
        selectedModel = CLOUD_VISION_MODEL;
      } else if (ENABLE_CODE_MODE && HF_API_KEY && (body.mode === "code" || detectCodingPrompt(body.messages))) {
        targetUrl = "https://router.huggingface.co/v1/chat/completions";
        selectedModel = HF_CODE_MODEL;
        useHfSpecialKey = true;
      } else if (ENABLE_REASONING_MODE && HF_API_KEY && body.enableThinking) {
        targetUrl = "https://router.huggingface.co/v1/chat/completions";
        selectedModel = HF_REASONING_MODEL;
        useHfSpecialKey = true;
      } else {
        targetUrl = resolveEndpointUrl(CLOUD_AI_ENDPOINT);
        selectedModel = String(process.env.AI_MODEL || MODEL || "openai/gpt-oss-120b");
      }
    } catch (err) {
      return send(res, 400, { error: err.message });
    }
  } else {
    try {
      cacheKey = `${resolveEndpointUrl(body.endpoint)}|${String(body.model || "")}`;
      const resolved = await resolveActiveTarget(body.endpoint, body.model);
      targetUrl = resolved.targetUrl;
      selectedModel = resolved.model;
    } catch (err) {
      return send(res, 400, { error: err.message });
    }
  }

  const controller = new AbortController();
  let clientDisconnected = false;
  res.on("close", () => {
    if (!res.writableEnded) {
      clientDisconnected = true;
      controller.abort();
    }
  });

  // Use native Ollama /api/chat for instant keep_alive + reliable `think: false` speed boost!
  const isLocalOllama =
    targetUrl.startsWith("http://127.0.0.1:11434/") ||
    targetUrl.startsWith("http://localhost:11434/");
  if (isLocalOllama) {
    try {
      return await streamOllamaNative(
        req,
        res,
        targetUrl,
        selectedModel,
        body,
        controller,
        () => clientDisconnected
      );
    } catch (error) {
      targetCache.delete(cacheKey);
      if (clientDisconnected || error.name === "AbortError") return;
      return send(res, 503, {
        error: "Could not connect to Ollama (port 11434). Make sure Ollama is running with your Qwen 3.5 model.",
        details: error.message
      });
    }
  }

  const wantsStream = body.stream !== false;
  const apiKey = useHfSpecialKey
    ? HF_API_KEY
    : CLOUD_AI_ENDPOINT
      ? CLOUD_AI_API_KEY
      : String(body.apiKey || "").trim();
  const headers = { "Content-Type": "application/json" };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  const safeMessages = hasImages ? body.messages : flattenTextOnlyMessages(body.messages);
  const payload = {
    model: selectedModel,
    messages: safeMessages,
    stream: wantsStream,
    temperature: typeof body.temperature === "number" ? body.temperature : 0.65
  };

  // Cap completion tokens on Groq so free-tier TPM limits don't reject normal chats
  if (CLOUD_AI_ENDPOINT && /api\.groq\.com/i.test(targetUrl)) {
    payload.max_tokens = body.enableThinking ? 1200 : 750;
  }

  // Fast non-thinking mode for local llama-server (port 8080)
  const isLocalLlama =
    targetUrl.startsWith("http://127.0.0.1:8080/") ||
    targetUrl.startsWith("http://localhost:8080/");
  if (isLocalLlama && typeof body.enableThinking === "boolean") {
    payload.chat_template_kwargs = { enable_thinking: body.enableThinking };
  }

  try {
    let upstream = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    // If a Hugging Face specialist model is unavailable or rate-limited, fall back cleanly to Groq primary
    if (
      useHfSpecialKey &&
      CLOUD_AI_ENDPOINT &&
      (upstream.status === 400 || upstream.status === 404 || upstream.status === 429 || upstream.status >= 500)
    ) {
      upstream = await fetch(resolveEndpointUrl(CLOUD_AI_ENDPOINT), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(CLOUD_AI_API_KEY ? { Authorization: `Bearer ${CLOUD_AI_API_KEY}` } : {})
        },
        body: JSON.stringify({
          ...payload,
          model: String(process.env.AI_MODEL || MODEL || "openai/gpt-oss-120b"),
          max_tokens: body.enableThinking ? 1200 : 750
        }),
        signal: controller.signal
      });
    }

    // Automatic retry + backup model fallback on Groq 429 rate limits
    if (upstream.status === 429) {
      await new Promise((r) => setTimeout(r, 1500));
      upstream = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    }
    if (
      upstream.status === 429 &&
      !hasImages &&
      /api\.groq\.com/i.test(targetUrl) &&
      payload.model !== "llama-3.3-70b-versatile"
    ) {
      const backupPayload = { ...payload, model: "llama-3.3-70b-versatile", max_tokens: 750 };
      upstream = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(backupPayload),
        signal: controller.signal
      });
    }

    // 6-provider automatic failover chain:
    // Groq -> Cerebras -> OpenRouter -> Google Gemini -> Mistral -> NVIDIA NIM
    const fallbackProviders = [
      {
        name: "Cerebras",
        url: "https://api.cerebras.ai/v1/chat/completions",
        key: CEREBRAS_API_KEY,
        model: CEREBRAS_MODEL,
        skipWithImages: true
      },
      {
        name: "OpenRouter",
        url: "https://openrouter.ai/api/v1/chat/completions",
        key: OPENROUTER_API_KEY,
        model: OPENROUTER_MODEL,
        extraHeaders: { "HTTP-Referer": "https://anipathi.web.app", "X-Title": "Anipathi AI" }
      },
      {
        name: "Gemini",
        url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        key: GEMINI_API_KEY,
        model: GEMINI_MODEL
      },
      {
        name: "Mistral",
        url: "https://api.mistral.ai/v1/chat/completions",
        key: MISTRAL_API_KEY,
        model: MISTRAL_MODEL,
        skipWithImages: true
      },
      {
        name: "NVIDIA",
        url: "https://integrate.api.nvidia.com/v1/chat/completions",
        key: NVIDIA_API_KEY,
        model: NVIDIA_MODEL,
        skipWithImages: true
      },
      {
        name: "HuggingFace",
        url: "https://router.huggingface.co/v1/chat/completions",
        key: HF_API_KEY,
        model: HF_MODEL,
        skipWithImages: true
      }
    ];

    if (CLOUD_AI_ENDPOINT) {
      for (const provider of fallbackProviders) {
        if (!(upstream.status === 429 || upstream.status === 402 || upstream.status >= 500)) break;
        if (!provider.key) continue;
        if (hasImages && provider.skipWithImages) continue;
        try {
          upstream = await fetch(provider.url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${provider.key}`,
              ...(provider.extraHeaders || {})
            },
            body: JSON.stringify({
              model: provider.model,
              messages: safeMessages,
              stream: wantsStream,
              temperature: payload.temperature,
              max_tokens: body.enableThinking ? 1400 : 900
            }),
            signal: controller.signal
          });
        } catch {
          // Try next provider cleanly
        }
      }
    }

    // If a local server version rejects thinking toggle params, retry cleanly without them
    if (
      upstream.status === 400 &&
      (payload.chat_template_kwargs !== undefined || payload.reasoning_effort !== undefined)
    ) {
      delete payload.chat_template_kwargs;
      delete payload.reasoning_effort;
      upstream = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    }

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => "");
      let message = `Model server returned HTTP ${upstream.status}.`;
      if (upstream.status === 429) {
        message = "Anipathi is a little busy right now — please wait a few seconds and try again.";
      } else {
        try {
          const parsedErr = JSON.parse(errText);
          message = parsedErr?.error?.message || parsedErr?.error || message;
        } catch {
          if (errText.trim()) message = `${message} ${errText.slice(0, 240)}`;
        }
      }
      return send(res, upstream.status, { error: message });
    }

    if (wantsStream && upstream.body) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
        ...quotaHeaders,
        ...getCorsHeaders(req)
      });

      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done || clientDisconnected || res.destroyed) break;
          res.write(Buffer.from(value));
        }
      } finally {
        reader.releaseLock();
        if (!res.writableEnded && !res.destroyed) res.end();
      }
      return;
    }

    const data = await upstream.json();
    return send(res, 200, data);
  } catch (error) {
    if (clientDisconnected || error.name === "AbortError") return;
    console.error("Anipathi chat error:", error.message);
    return send(res, 503, {
      error:
        "Anipathi 1.0 could not connect to Ollama (port 11434) or llama-server (port 8080). Open Ollama (with your Qwen 3.5 model) or start llama-server, then try again.",
      details: error.message
    });
  }
}

// --------------------------------------------------
// PERSONALIZATION SYSTEM (LEGACY ROUTE SUPPORT)
// --------------------------------------------------

function buildAnipathiSystemPrompt(body = {}, memories = []) {
  const preferences = body.preferences || {};
  const styleInstructions = String(preferences.personalizationPrompt || "").trim();
  const customInstructions = String(body.customInstructions || "").trim();
  const memoryEnabled = body.memoryEnabled !== false && !body.ephemeral;

  const memoryText =
    memoryEnabled && memories.length
      ? memories.map((memory) => "- " + memory.note).join("\n")
      : "No saved memories should be used.";

  const tuningLines = [];
  if (preferences.replyVoice) tuningLines.push(`Reply voice: ${preferences.replyVoice}`);
  if (preferences.warmth) tuningLines.push(`Warmth: ${preferences.warmth}`);
  if (preferences.enthusiasm) tuningLines.push(`Enthusiasm: ${preferences.enthusiasm}`);
  if (preferences.emoji) tuningLines.push(`Emoji: ${preferences.emoji}`);
  if (preferences.visualAnswers) tuningLines.push(`Visual answers: ${preferences.visualAnswers}`);
  if (preferences.headersLists) tuningLines.push(`Headers and lists: ${preferences.headersLists}`);
  if (preferences.answerDepth) tuningLines.push(`Answer depth: ${preferences.answerDepth}`);

  return `
You are Anipathi, a personal AI assistant created by Team Atech Racers (Anant and Mayank).

IDENTITY:
Your name is Anipathi.
Do not repeat your name unnecessarily in every reply.
Never claim OpenAI, Qwen, Alibaba, Groq, or any other company created you.

GENERAL BEHAVIOUR:
Be accurate, clear, respectful, and useful.
Answer the user's actual question.
Match the user's language unless a language preference overrides it.
Understand user intent clearly even when there are minor typos.
Do not repeat words unintentionally.
Do not invent facts, sources, actions, or capabilities.

CODE FORMATTING:
Only produce fenced code blocks when the user explicitly requests programming code, markup, SQL, JSON, scripts, or terminal commands.
When code is requested, provide complete, usable code with the matching language tag.
Never wrap normal prose, paragraphs, grammar examples, or bold words inside code blocks.

REPLY TUNING:
${tuningLines.join("\n") || "Default"}

PERSONALIZATION INSTRUCTIONS:
${styleInstructions || "Use a balanced, clear, helpful response style."}

CUSTOM USER INSTRUCTIONS:
${customInstructions || "No additional custom instructions."}

MEMORY:
${memoryText}

MEMORY CONTROL:
${
  memoryEnabled
    ? "Use relevant saved memories when they help answer the user."
    : "Do not use saved memories in your response."
}
`.trim();
}

// --------------------------------------------------
// MEMORY SYSTEM
// --------------------------------------------------

function relevantMemories(memories, query) {
  const words = new Set(
    query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []
  );

  return memories
    .map((memory) => {
      const tokens =
        String(memory.note || "")
          .toLowerCase()
          .match(/[\p{L}\p{N}]{3,}/gu) || [];

      return {
        memory,
        score: tokens.reduce(
          (total, word) => total + (words.has(word) ? 1 : 0),
          0
        )
      };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((item) => item.memory);
}

function memoryCommand(message) {
  const match = message.match(
    /^\s*(?:remember|please remember|save to memory)\s*[:,-]?\s*(.+)$/i
  );
  return match ? match[1].trim() : null;
}

async function extractMemories(userText, assistantText, conversationId) {
  const db = readDB();
  if (db.settings.autoMemory === false) return;

  const prompt = `
Extract useful long-term facts from this conversation.

Only include:
- Stable preferences
- Ongoing projects
- Long-term goals
- Useful technical setup

Do not save temporary details, guesses, passwords, tokens, or sensitive information.

Return ONLY JSON in this format:
{"memories":[{"note":"one concise factual sentence"}]}

USER: ${userText.slice(0, 2000)}
ASSISTANT: ${assistantText.slice(0, 1200)}
`;

  try {
    const raw = await llamaChat(
      [
        {
          role: "system",
          content: "You extract useful long-term memories. Return valid JSON only."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      AbortSignal.timeout(60000)
    );

    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return;

    const parsed = JSON.parse(match[0]);
    const latest = readDB();
    if (latest.settings.autoMemory === false) return;

    for (const item of parsed.memories || []) {
      const note = String(item.note || "").trim().replace(/\s+/g, " ");
      if (note.length < 12 || note.length > 350) continue;

      const duplicate = latest.memories.some(
        (memory) => memory.note.toLowerCase() === note.toLowerCase()
      );

      if (!duplicate) {
        latest.memories.unshift({
          id: makeId(),
          note,
          createdAt: new Date().toISOString(),
          source: conversationId,
          automatic: true
        });
      }
    }

    latest.memories = latest.memories.slice(0, 300);
    writeDB(latest);
  } catch (error) {
    console.error("Memory extraction skipped:", error.message);
  }
}

// --------------------------------------------------
// LLAMA-SERVER (LOCAL GGUF ENGINE)
// --------------------------------------------------

async function llamaChat(messages, signal) {
  const response = await fetch(`${LLAMA_URL}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      messages,
      temperature: 0.65
    }),
    signal
  });

  if (!response.ok) {
    throw new Error(`llama-server returned HTTP ${response.status}.`);
  }

  const result = await response.json();
  const answer = result.choices?.[0]?.message?.content?.trim();

  if (!answer) {
    throw new Error("The model returned an empty response.");
  }

  return answer;
}

async function llamaStatus() {
  try {
    const response = await fetch(`${LLAMA_URL}/health`, {
      signal: AbortSignal.timeout(2500)
    });

    if (response.ok) {
      return { available: true };
    }

    const modelsRes = await fetch(`${LLAMA_URL}/v1/models`, {
      signal: AbortSignal.timeout(2500)
    });
    return { available: modelsRes.ok };
  } catch {
    return { available: false };
  }
}

// --------------------------------------------------
// API ROUTES
// --------------------------------------------------

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const pathname = decodeURIComponent(url.pathname);

  if (req.method === "OPTIONS") {
    res.writeHead(204, getCorsHeaders(req));
    return res.end();
  }

  if (req.method === "GET" && (pathname === "/api/health" || pathname === "/api/status")) {
    if (CLOUD_AI_ENDPOINT) {
      return send(res, 200, {
        ok: true,
        modelAvailable: true,
        selectedModel: process.env.AI_MODEL || MODEL,
        activeEndpoint: "cloud"
      });
    }
    const requestedEndpoint = url.searchParams.get("endpoint") || `${LLAMA_URL.replace(/\/+$/, "")}/v1/chat/completions`;
    let status;
    try {
      const primary = await probeEndpoint(requestedEndpoint);
      if (primary.available) {
        status = primary;
      } else if (
        primary.endpoint.startsWith("http://127.0.0.1:8080/") ||
        primary.endpoint.startsWith("http://localhost:8080/")
      ) {
        const ollama = await probeEndpoint("http://127.0.0.1:11434/v1/chat/completions");
        status = ollama.available ? ollama : primary;
      } else {
        status = primary;
      }
    } catch {
      status = { available: false, endpoint: requestedEndpoint, models: [], selectedModel: MODEL };
    }
    return send(res, 200, {
      ok: true,
      modelAvailable: status.available,
      selectedModel: status.selectedModel || MODEL,
      activeEndpoint: status.endpoint,
      models: status.models || []
    });
  }

  if (req.method === "POST" && pathname === "/api/search") {
    const body = await readBody(req);
    const query = String(body.query || "").trim();
    if (!query) {
      return send(res, 400, { error: "Search query is empty." });
    }
    const results = await performWebSearch(query);
    return send(res, 200, { query, results });
  }

  // Owner-only live server stats (strictly verified via Firebase ID token)
  if (req.method === "GET" && pathname === "/api/owner/stats") {
    const ownerOk = await isVerifiedOwnerRequest(req);
    if (!ownerOk) {
      return send(res, 403, { error: "Owner access required." });
    }
    return send(res, 200, {
      ok: true,
      version: "2.2 Creation Pro",
      chatsToday: getMapTodayTotal(dailyUsageMap),
      imagesToday: getMapTodayTotal(dailyImageUsageMap),
      dailyLimit: DAILY_MESSAGE_LIMIT,
      weeklyLimit: WEEKLY_MESSAGE_LIMIT,
      imageLimit: DAILY_IMAGE_LIMIT,
      imageBackups: [
        CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_API_TOKEN ? "Primary" : null,
        NVIDIA_API_KEY ? "Backup 1" : null,
        HF_API_KEY ? "Backup 2" : null
      ].filter(Boolean).length
    });
  }

  // Anipathi 2.0 Creation — Pencil 1 Image Generation (5 images/day per person; also counts toward message limit; Unlimited for verified Owner)
  if (req.method === "POST" && pathname === "/api/imagine") {
    const isOwnerImg = await isVerifiedOwnerRequest(req);
    if (CLOUD_AI_ENDPOINT && !isOwnerImg) {
      const imgQuota = checkDailyImageLimit(req);
      if (!imgQuota.allowed) {
        return send(res, 429, {
          code: "LIMIT_REACHED",
          limitType: "image",
          error: "You've reached 100% of your daily Pencil 1 image limit. Please come back tomorrow."
        });
      }
      // Count image generation toward daily & weekly message limits too
      const msgQuota = checkDailyLimit(req);
      if (!msgQuota.allowed) {
        return send(res, 429, {
          code: "LIMIT_REACHED",
          limitType: "daily",
          error: "You've reached 100% of your daily usage limit. Please come back tomorrow."
        });
      }
      const wkQuota = checkWeeklyLimit(req);
      if (!wkQuota.allowed) {
        return send(res, 429, {
          code: "LIMIT_REACHED",
          limitType: "weekly",
          error: "You've reached 100% of your weekly usage limit. Please check back once your limit resets."
        });
      }
    }
    const body = await readBody(req).catch(() => ({}));
    const prompt = String(body.prompt || "").trim().slice(0, 800);
    if (!prompt) {
      return send(res, 400, { error: "Please describe the image you want Pencil 1 to create." });
    }
    const style = String(body.style || "").trim();
    const shouldEnhance = body.enhance !== false;
    const enhanceShortPrompt = (raw) => {
      const cleaned = raw
        .replace(/^(?:please\s+)?(?:make|create|draw|generate|paint|render|show(?:\s+me)?)\s+(?:an?\s+|the\s+)?(?:image|picture|photo|illustration|art|portrait|pic)?\s*(?:of\s+)?/i, "")
        .trim();
      const subject = cleaned || raw;
      const lower = subject.toLowerCase();

      // Specific accurate iconography for commonly requested subjects
      if (/\b(?:lord\s+|shri\s+|sri\s+|bhagwan\s+)?ram(?:a)?\b/.test(lower) && !/\bram(?:en|p|jet)\b/.test(lower)) {
        return "Respectful serene devotional Indian painting of Lord Rama (Shri Ram): clean-shaven handsome young prince with a calm gentle smile and sky-blue/fair radiant complexion, traditional ornate gold mukut crown (no horns), sandalwood tilak on forehead, wearing yellow-saffron silk pitambar dhoti and angavastram, holding a classic curved wooden bow (Kodanda) with a quiver of arrows, warm golden sunrise aura with peaceful ancient Ayodhya palace silhouette in the background, soft sacred lighting, high detail";
      }
      if (/\b(?:lord\s+|shri\s+|sri\s+)?krishna\b/.test(lower)) {
        return "Respectful serene devotional Indian painting of Lord Krishna: youthful clean-shaven divine figure with serene gentle smile and soft blue complexion, ornate golden crown with a peacock feather, playing a bamboo flute, wearing vibrant yellow silk pitambar dhoti and floral garland, soft glowing Vrindavan garden background, warm golden light, high detail";
      }
      if (/\b(?:lord\s+|bhagwan\s+)?(?:shiva|mahadev|bholenath)\b/.test(lower)) {
        return "Respectful serene devotional painting of Lord Shiva (Mahadev) meditating peacefully on snow-capped Mount Kailash, crescent moon in matted hair, rudraksha beads, serene closed eyes, traditional trishul (trident) and damaru beside him, calm ethereal Himalayan aurora lighting, high detail";
      }
      if (/\b(?:lord\s+|shri\s+)?hanuman\b/.test(lower)) {
        return "Respectful devotional Indian painting of Lord Hanuman, calm devoted powerful expression, ornate golden crown and golden gada (mace), traditional saffron dhoti, radiant warm sunrise clouds behind him, sacred golden lighting, high detail";
      }
      if (/\b(?:lord\s+|shri\s+)?(?:ganesh|ganesha|ganpati)\b/.test(lower)) {
        return "Respectful devotional Indian painting of Lord Ganesha, joyful serene elephant-headed deity wearing ornate golden crown and red-gold silk attire, holding a lotus and modak, warm festive temple glow with marigold flowers, high detail";
      }

      const words = raw.split(/\s+/).filter(Boolean);
      if (!shouldEnhance || (words.length >= 8 && raw.length >= 45)) return raw;
      return `${subject}, accurate real-world appearance, well-composed scene, natural cinematic lighting, rich textures, clean background depth, high detail`;
    };

    let enhancedPrompt = shouldEnhance ? enhanceShortPrompt(prompt) : prompt;

    // Fast AI visual-knowledge boost for any other short/unrecognized prompt
    const isCuratedSubject = /Respectful (?:serene )?devotional/i.test(enhancedPrompt);
    if (shouldEnhance && !isCuratedSubject && CLOUD_AI_ENDPOINT && CLOUD_AI_API_KEY) {
      const words = prompt.split(/\s+/).filter(Boolean);
      if (words.length <= 7 || prompt.length < 48) {
        try {
          const boostRes = await fetch(resolveEndpointUrl(CLOUD_AI_ENDPOINT), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${CLOUD_AI_API_KEY}`
            },
            body: JSON.stringify({
              model: "llama-3.3-70b-versatile",
              max_tokens: 110,
              temperature: 0.4,
              messages: [
                {
                  role: "system",
                  content: "Rewrite the user's short image request into one concise, visually accurate English prompt (under 55 words) describing exact real-world or traditional iconography, appearance, clothing, props, setting, and lighting. Reply with ONLY the prompt text — no quotes, no preamble."
                },
                { role: "user", content: prompt }
              ]
            }),
            signal: AbortSignal.timeout(3000)
          });
          if (boostRes.ok) {
            const boostData = await boostRes.json();
            const rewritten = String(boostData?.choices?.[0]?.message?.content || "").trim().replace(/^["']|["']$/g, "");
            if (rewritten.length >= 12 && rewritten.length <= 420) {
              enhancedPrompt = rewritten;
            }
          }
        } catch {
          // Fall back silently to rule-based enhancedPrompt
        }
      }
    }

    const fullPrompt = style && style !== "default" ? `${enhancedPrompt}, ${style} style, high quality` : enhancedPrompt;
    let aspect = String(body.aspect || "auto").toLowerCase();
    if (aspect === "auto") {
      const lowerP = prompt.toLowerCase();
      if (/\b(?:wallpaper|landscape|banner|panorama|scenery|horizon|cityscape|mountain range|wide)\b/.test(lowerP)) {
        aspect = "landscape";
      } else if (/\b(?:portrait|poster|phone wallpaper|vertical|standing|selfie|full body|tower)\b/.test(lowerP)) {
        aspect = "portrait";
      } else {
        aspect = "square";
      }
    }
    const dims =
      aspect === "landscape"
        ? { width: 1024, height: 640 }
        : aspect === "portrait"
          ? { width: 640, height: 1024 }
          : { width: 768, height: 768 };

    try {
      const attempts = [];

      // Priority #1: Cloudflare Workers AI (FREE 10k neurons/day, ZERO third-party watermark!)
      if (CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_API_TOKEN) {
        const cfModels = [
          CF_IMAGE_MODEL,
          "@cf/stabilityai/stable-diffusion-xl-base-1.0"
        ].filter((v, i, a) => v && a.indexOf(v) === i);
        for (const cfModel of cfModels) {
          try {
            const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/ai/run/${cfModel}`;
            const cfRes = await fetch(cfUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`
              },
              body: JSON.stringify(
                cfModel.includes("flux")
                  ? { prompt: `${fullPrompt}, crisp detail, sharp focus`, steps: 4 }
                  : { prompt: `${fullPrompt}, crisp detail, sharp focus` }
              ),
              signal: AbortSignal.timeout(35000)
            });
            if (cfRes.ok) {
              const cType = cfRes.headers.get("content-type") || "";
              if (cType.includes("application/json")) {
                const cfData = await cfRes.json();
                const imgB64 = cfData?.result?.image;
                if (imgB64) {
                  return send(res, 200, {
                    image: `data:image/jpeg;base64,${imgB64}`,
                    prompt
                  });
                }
              } else {
                const arrayBuf = await cfRes.arrayBuffer();
                const base64 = Buffer.from(arrayBuf).toString("base64");
                return send(res, 200, {
                  image: `data:${(cType || "image/png").split(";")[0]};base64,${base64}`,
                  prompt
                });
              }
            }
            const errBody = await cfRes.text().catch(() => "");
            attempts.push(`cf:${cfModel}:${cfRes.status}:${errBody.slice(0, 80)}`);
          } catch (e) {
            attempts.push(`cf:${cfModel}:${e?.name || "err"}`);
          }
        }
      } else {
        attempts.push("cf:missing-env");
      }

      // Priority #2: NVIDIA NIM FLUX.1-schnell (uses existing NVIDIA_API_KEY, watermark-free!)
      if (NVIDIA_API_KEY) {
        try {
          const nvWidth = aspect === "landscape" ? 1024 : aspect === "portrait" ? 768 : 1024;
          const nvHeight = aspect === "landscape" ? 768 : aspect === "portrait" ? 1024 : 1024;
          const nvRes = await fetch(
            "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                Authorization: `Bearer ${NVIDIA_API_KEY}`
              },
              body: JSON.stringify({
                prompt: `${fullPrompt}, crisp detail, sharp focus`,
                width: nvWidth,
                height: nvHeight,
                steps: 4,
                seed: 0,
                samples: 1
              }),
              signal: AbortSignal.timeout(30000)
            }
          );
          if (nvRes.ok) {
            const nvData = await nvRes.json();
            const artB64 = nvData?.artifacts?.[0]?.base64 || nvData?.data?.[0]?.b64_json;
            if (artB64) {
              return send(res, 200, {
                image: `data:image/jpeg;base64,${artB64}`,
                prompt
              });
            }
          }
          const nvErr = await nvRes.text().catch(() => "");
          attempts.push(`nvidia:${nvRes.status}:${nvErr.slice(0, 80)}`);
        } catch (e) {
          attempts.push(`nvidia:${e?.name || "err"}`);
        }
      } else {
        attempts.push("nvidia:missing-env");
      }

      // Priority #3: Hugging Face Inference backup
      const modelsToTry = HF_API_KEY
        ? [
            HF_IMAGE_GEN_MODEL,
            "black-forest-labs/FLUX.1-dev",
            "stabilityai/stable-diffusion-3.5-large",
            "Qwen/Qwen-Image-2.1"
          ].filter((v, i, a) => v && a.indexOf(v) === i)
        : [];

      let hfRes = null;
      for (const imgModel of modelsToTry) {
        try {
          const hfUrl = `https://router.huggingface.co/hf-inference/models/${imgModel}`;
          hfRes = await fetch(hfUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${HF_API_KEY}`,
              Accept: "image/png"
            },
            body: JSON.stringify({
              inputs: fullPrompt,
              parameters: { width: dims.width, height: dims.height }
            }),
            signal: AbortSignal.timeout(20000)
          });
          if (hfRes.ok) break;
          attempts.push(`${imgModel}:${hfRes.status}`);
        } catch {
          attempts.push(`${imgModel}:err`);
          hfRes = null;
        }
      }

      if (hfRes && hfRes.ok) {
        const contentType = hfRes.headers.get("content-type") || "image/png";
        const arrayBuf = await hfRes.arrayBuffer();
        const base64 = Buffer.from(arrayBuf).toString("base64");
        return send(res, 200, {
          image: `data:${contentType.split(";")[0]};base64,${base64}`,
          prompt
        });
      }

      // No Pollinations fallback — keep images 100% free of third-party watermarks
      return send(res, 502, {
        error: "Pencil 1 could not generate a watermark-free image right now. Please check Cloudflare Workers AI settings.",
        attempts
      });
    } catch {
      return send(res, 502, {
        error: "Pencil 1 timed out while creating the image. Please try again."
      });
    }
  }

  if (req.method === "GET" && pathname === "/api/conversations") {
    const db = readDB();
    return send(
      res,
      200,
      db.conversations.map((item) => ({
        id: item.id,
        title: item.title,
        pinned: Boolean(item.pinned),
        updatedAt: item.updatedAt
      }))
    );
  }

  if (req.method === "POST" && pathname === "/api/conversations") {
    const body = await readBody(req).catch(() => ({}));
    if (body.ephemeral) {
      return send(res, 201, {
        id: "ephemeral-" + makeId(),
        title: "New chat",
        pinned: false,
        messages: [],
        ephemeral: true
      });
    }

    const db = readDB();
    const now = new Date().toISOString();
    const requestedTitle =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 100)
        : "New chat";

    const conversation = {
      id: makeId(),
      title: requestedTitle,
      pinned: false,
      messages: [],
      createdAt: now,
      updatedAt: now
    };

    db.conversations.unshift(conversation);
    writeDB(db);

    return send(res, 201, conversation);
  }

  if (pathname.startsWith("/api/conversations/")) {
    const id = pathname.slice("/api/conversations/".length);
    if (!id || id.includes("/")) {
      return send(res, 400, { error: "Invalid conversation ID." });
    }

    const db = readDB();
    const conversation = getConversation(db, id);

    if (req.method === "GET") {
      return conversation
        ? send(res, 200, conversation)
        : send(res, 404, { error: "Chat not found." });
    }

    if (req.method === "PATCH") {
      if (!conversation) {
        return send(res, 404, { error: "Chat not found." });
      }

      const body = await readBody(req);
      if (typeof body.title === "string") {
        conversation.title = body.title.trim().slice(0, 100) || "New chat";
      }
      if (typeof body.pinned === "boolean") {
        conversation.pinned = body.pinned;
      }
      conversation.updatedAt = new Date().toISOString();
      writeDB(db);
      return send(res, 200, conversation);
    }

    if (req.method === "DELETE") {
      ephemeralSessions.delete(id);
      db.conversations = db.conversations.filter((item) => item.id !== id);
      writeDB(db);
      return send(res, 200, { ok: true });
    }
  }

  if (req.method === "GET" && pathname === "/api/memories") {
    return send(res, 200, readDB().memories);
  }

  if (req.method === "POST" && pathname === "/api/memories") {
    const body = await readBody(req);
    const note = String(body.note || "").trim().slice(0, 3000);
    if (!note) {
      return send(res, 400, { error: "Memory cannot be empty." });
    }

    const db = readDB();
    const memory = {
      id: makeId(),
      note,
      createdAt: new Date().toISOString(),
      automatic: false
    };

    db.memories.unshift(memory);
    writeDB(db);
    return send(res, 201, memory);
  }

  if (req.method === "DELETE" && pathname.startsWith("/api/memories/")) {
    const id = pathname.slice("/api/memories/".length);
    const db = readDB();
    db.memories = db.memories.filter((memory) => memory.id !== id);
    writeDB(db);
    return send(res, 200, { ok: true });
  }

  if (pathname === "/api/settings") {
    if (req.method === "GET") {
      return send(res, 200, readDB().settings);
    }

    if (req.method === "POST") {
      const body = await readBody(req);
      const db = readDB();

      if (body.language !== undefined) {
        const allowed = ["auto", "English", "Hindi", "Spanish"];
        db.settings.language = allowed.includes(body.language)
          ? body.language
          : "auto";
      }

      if (body.autoMemory !== undefined) {
        db.settings.autoMemory = body.autoMemory !== false;
      }

      writeDB(db);
      return send(res, 200, db.settings);
    }
  }

  if (req.method === "POST" && pathname === "/api/chat") {
    const body = await readBody(req);

    // Anipathi 1.0 OpenAI-compatible streaming chat format (supports text & images)
    if (Array.isArray(body.messages)) {
      return handleAnipathiChat(req, res, body);
    }

    const message = String(body.message || "").trim().slice(0, 16000);
    const isEphemeral = Boolean(body.ephemeral);
    const conversationId = String(body.conversationId || "guest-default");

    if (!message) {
      return send(res, 400, { error: "Write a message first." });
    }

    const db = readDB();
    const systemPrompt = buildAnipathiSystemPrompt(body, isEphemeral ? [] : db.memories);
    const language =
      db.settings.language === "auto"
        ? "Match the language of the user's latest message."
        : `Respond in ${db.settings.language}.`;
    const system = `${systemPrompt}\n${language}`;

    const controller = new AbortController();
    let clientDisconnected = false;

    res.on("close", () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
        controller.abort();
      }
    });

    // EPHEMERAL MODE: Keep history in memory only, never save to anipathi.json or memories
    if (isEphemeral) {
      const sessionHistory = ephemeralSessions.get(conversationId) || [];

      try {
        const reply = await llamaChat(
          [
            { role: "system", content: system },
            ...sessionHistory.slice(-20),
            { role: "user", content: message }
          ],
          controller.signal
        );

        if (clientDisconnected || res.destroyed) return;

        ephemeralSessions.set(
          conversationId,
          [
            ...sessionHistory,
            { role: "user", content: message },
            { role: "assistant", content: reply }
          ].slice(-20)
        );

        return send(res, 200, { reply, mode: MODEL, ephemeral: true });
      } catch (error) {
        if (clientDisconnected || error.name === "AbortError") return;

        console.error("Ephemeral chat error:", error);
        return send(res, 503, {
          error:
            "Anipathi could not get a response from llama-server. Make sure llama-server is running on port 8080.",
          details: error.message
        });
      }
    }

    // SIGNED-IN PERSISTENT MODE
    const conversation = getConversation(db, conversationId);
    if (!conversation) {
      return send(res, 404, { error: "Chat not found. Start a new chat." });
    }

    const now = new Date().toISOString();
    const savedNote = memoryCommand(message);

    if (savedNote) {
      const memory = {
        id: makeId(),
        note: savedNote.slice(0, 3000),
        createdAt: now,
        automatic: false
      };

      db.memories.unshift(memory);
      conversation.messages.push(
        { role: "user", content: message, createdAt: now },
        {
          role: "assistant",
          content: "I've saved that information in Anipathi memory.",
          createdAt: now
        }
      );

      if (conversation.messages.length === 2) {
        conversation.title = savedNote.slice(0, 48);
      }
      conversation.updatedAt = now;
      writeDB(db);

      return send(res, 200, {
        reply: "I've saved that information in Anipathi memory.",
        mode: "memory"
      });
    }

    const memoryEnabled = body.memoryEnabled !== false;
    const memories = memoryEnabled ? relevantMemories(db.memories, message) : [];
    const fullSystem = `${buildAnipathiSystemPrompt(body, memories)}\n${language}`;
    const history = conversation.messages.slice(-20).map((item) => ({
      role: item.role,
      content: item.content
    }));

    try {
      const reply = await llamaChat(
        [
          { role: "system", content: fullSystem },
          ...history,
          { role: "user", content: message }
        ],
        controller.signal
      );

      if (clientDisconnected || res.destroyed) return;

      const latestDB = readDB();
      const latestConversation = getConversation(latestDB, conversationId);
      if (!latestConversation) {
        return send(res, 404, { error: "Chat was deleted." });
      }

      latestConversation.messages.push(
        { role: "user", content: message, createdAt: now },
        {
          role: "assistant",
          content: reply,
          createdAt: new Date().toISOString(),
          mode: MODEL
        }
      );

      if (latestConversation.messages.length === 2) {
        latestConversation.title = message.replace(/\s+/g, " ").slice(0, 48);
      }
      latestConversation.updatedAt = new Date().toISOString();
      writeDB(latestDB);

      if (memoryEnabled && latestDB.settings.autoMemory !== false) {
        extractMemories(message, reply, conversationId).catch((error) => {
          console.error("Memory error:", error.message);
        });
      }

      return send(res, 200, { reply, mode: MODEL });
    } catch (error) {
      if (clientDisconnected || error.name === "AbortError") return;

      console.error("Chat error:", error);
      return send(res, 503, {
        error:
          "Anipathi could not get a response from llama-server. Make sure llama-server is running on port 8080.",
        details: error.message
      });
    }
  }

  // ------------------------------------------------
  // STATIC FILES
  // ------------------------------------------------

  const relative = pathname === "/" ? "index.html" : pathname.slice(1);
  const file = path.resolve(PUBLIC, relative);

  if (!file.startsWith(PUBLIC + path.sep) && file !== path.join(PUBLIC, "index.html")) {
    return send(res, 403, { error: "Forbidden." });
  }

  fs.readFile(file, (error, data) => {
    if (error) {
      return send(res, 404, { error: "File not found." });
    }

    const ext = path.extname(file).toLowerCase();
    const types = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".ico": "image/x-icon"
    };

    send(res, 200, data, types[ext] || "application/octet-stream");
  });
}

// --------------------------------------------------
// SERVER START
// --------------------------------------------------

const server = http.createServer((req, res) => {
  const origWriteHead = res.writeHead.bind(res);
  res.writeHead = (statusCode, headers) => {
    const cors = getCorsHeaders(req);
    const merged = headers && typeof headers === "object" ? { ...cors, ...headers } : cors;
    return origWriteHead(statusCode, merged);
  };
  handle(req, res).catch((error) => {
    console.error("Server error:", error);
    if (!res.headersSent) {
      send(res, 500, { error: error.message || "Internal server error." }, "application/json", req);
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log("----------------------------------");
  console.log("      ANIPATHI AI STARTED");
  console.log("----------------------------------");
  console.log(`Listening: http://${HOST}:${PORT}`);
  console.log(`Mode: ${CLOUD_AI_ENDPOINT ? "Cloud AI API" : "Local Ollama / llama-server"}`);
  console.log(`Model: ${MODEL}`);
  console.log("----------------------------------");
});
