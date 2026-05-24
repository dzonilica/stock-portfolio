const WATCHLIST_SYMBOLS = [
  'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'META',
  'TSLA', 'NVDA', 'AMD', 'INTC', 'NFLX',
  'JPM', 'BAC', 'V', 'MA', 'GS',
  'WMT', 'COST', 'NKE', 'MCD', 'KO',
  'DIS', 'BA', 'JNJ', 'ORCL', 'BABA',
];
const CACHE_TTL_MS = 30 * 60 * 1000;

const quoteCache = new Map();

async function fetchQuote(symbol) {
  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) {
    throw new Error('FINNHUB_API_KEY nije podešen u .env');
  }

  const url = `https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${apiKey}`;
  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error('Finnhub rate limit prekoračen');
    }
    throw new Error(`Finnhub greška: HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!data || typeof data.c !== 'number' || data.c === 0) {
    throw new Error(`Akcija ${symbol} nije pronađena`);
  }

  return {
    symbol,
    price: data.c,
    change: data.d ?? 0,
    changePercent: ((data.dp ?? 0).toFixed(2)) + '%',
    high: data.h,
    low: data.l,
    open: data.o,
    previousClose: data.pc,
    lastUpdate: new Date((data.t || Date.now() / 1000) * 1000).toISOString().split('T')[0],
  };
}

async function getCachedQuote(symbol, force = false) {
  const cached = quoteCache.get(symbol);
  const now = Date.now();

  if (!force && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return { ...cached.data, cached: true, fetchedAt: cached.fetchedAt };
  }

  const data = await fetchQuote(symbol);
  quoteCache.set(symbol, { data, fetchedAt: now });
  return { ...data, cached: false, fetchedAt: now };
}

async function fetchLivePrice(symbol) {
  const data = await fetchQuote(symbol);
  quoteCache.set(symbol, { data, fetchedAt: Date.now() });
  return data.price;
}

async function getWatchlist(force = false) {
  const now = Date.now();
  let oldestFetch = now;
  let apiCallsUsed = 0;
  let apiLimited = false;

  const tasks = WATCHLIST_SYMBOLS.map(async (symbol) => {
    const cached = quoteCache.get(symbol);
    const isFresh = cached && now - cached.fetchedAt < CACHE_TTL_MS;

    if (!force && isFresh) {
      oldestFetch = Math.min(oldestFetch, cached.fetchedAt);
      return { ...cached.data, cached: true, fetchedAt: cached.fetchedAt };
    }

    try {
      const data = await fetchQuote(symbol);
      quoteCache.set(symbol, { data, fetchedAt: now });
      apiCallsUsed++;
      return { ...data, cached: false, fetchedAt: now };
    } catch (err) {
      apiLimited = true;
      if (cached) {
        oldestFetch = Math.min(oldestFetch, cached.fetchedAt);
        return { ...cached.data, cached: true, fetchedAt: cached.fetchedAt, stale: true };
      }
      return { symbol, error: err.message };
    }
  });

  const settled = await Promise.allSettled(tasks);
  const results = settled.map((r, i) =>
    r.status === 'fulfilled' ? r.value : { symbol: WATCHLIST_SYMBOLS[i], error: r.reason?.message || 'fetch fail' }
  );

  return {
    stocks: results,
    lastUpdated: results.length > 0 ? Math.min(oldestFetch, now) : now,
    apiCallsUsed,
    apiLimited,
  };
}

module.exports = {
  fetchQuote,
  getCachedQuote,
  fetchLivePrice,
  getWatchlist,
  WATCHLIST_SYMBOLS,
};
