import type { Candle, ConnectionState, Timeframe } from "../types";
import {
  toBybitInterval,
  toGatePair,
  toKrakenInterval,
  toKrakenPair,
  toOkxBar,
  toOkxCandleChannel,
  toOkxInstId,
} from "./constants";
import { marketById } from "./markets";
import {
  mergeCandles,
  parseBinanceKlines,
  parseBiquoteOhlc,
  parseBybitKlines,
  parseGateCandles,
  parseKrakenOhlc,
  parseOkxCandles,
  parseOkxIndexCandles,
  upsertCandle,
} from "./parse";

type Handlers = {
  onCandles: (candles: Candle[]) => void;
  onStatus: (state: ConnectionState) => void;
};

type SocketHandle = {
  close: () => void;
};

type HistorySource = {
  name: string;
  url: (symbol: string, interval: Timeframe, limit: number) => string | null;
  parse: (payload: unknown) => Candle[];
};

const HISTORY_SOURCES: HistorySource[] = [
  {
    name: "Binance Vision",
    url: (symbol, interval, limit) =>
      `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
    parse: parseBinanceKlines,
  },
  {
    name: "Binance",
    url: (symbol, interval, limit) =>
      `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
    parse: parseBinanceKlines,
  },
  {
    name: "Bybit",
    url: (symbol, interval, limit) =>
      `https://api.bybit.com/v5/market/kline?category=spot&symbol=${symbol}&interval=${toBybitInterval(interval)}&limit=${limit}`,
    parse: parseBybitKlines,
  },
  {
    name: "OKX",
    url: (symbol, interval, limit) => {
      const instId = symbol.endsWith("USDT") ? `${symbol.slice(0, -4)}-USDT` : symbol;
      return `https://www.okx.com/api/v5/market/candles?instId=${instId}&bar=${toOkxBar(interval)}&limit=${Math.min(limit, 300)}`;
    },
    parse: parseOkxCandles,
  },
  {
    name: "Gate",
    url: (symbol, interval, limit) =>
      `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${toGatePair(symbol)}&interval=${interval}&limit=${limit}`,
    parse: parseGateCandles,
  },
  {
    name: "Kraken",
    url: (symbol, interval) => {
      const pair = toKrakenPair(symbol);
      if (!pair) return null;
      return `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${toKrakenInterval(interval)}`;
    },
    parse: parseKrakenOhlc,
  },
];

function parseNum(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function fromBinanceKline(payload: unknown): Candle | null {
  if (!payload || typeof payload !== "object") return null;
  const k = (payload as { k?: Record<string, unknown> }).k;
  if (!k) return null;
  const time = parseNum(k.t);
  const open = parseNum(k.o);
  const high = parseNum(k.h);
  const low = parseNum(k.l);
  const close = parseNum(k.c);
  const volume = parseNum(k.v);
  if (![time, open, high, low, close].every(Number.isFinite)) return null;
  return {
    time: Math.floor(time / 1000),
    open,
    high,
    low,
    close,
    volume: Number.isFinite(volume) ? volume : 0,
  };
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

async function loadDirectHistory(
  symbol: string,
  interval: Timeframe,
  limit: number,
): Promise<{ source: string; candles: Candle[] } | null> {
  for (const source of HISTORY_SOURCES) {
    const url = source.url(symbol, interval, limit);
    if (!url) continue;
    try {
      const payload = await fetchJson(url);
      const candles = source.parse(payload).slice(-limit);
      if (candles.length > 0) {
        return { source: source.name, candles };
      }
    } catch {
      // CORS, geo-block, or an unavailable public host: try the next one.
    }
  }
  return null;
}

async function loadProxyHistory(
  symbol: string,
  interval: Timeframe,
  limit: number,
): Promise<{ source: string; candles: Candle[] } | null> {
  try {
    const proxy = await fetch(
      `/api/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`,
      { cache: "no-store", signal: AbortSignal.timeout(8000) },
    );
    if (!proxy.ok) return null;
    const contentType = proxy.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) return null;
    const body = (await proxy.json()) as { source?: string; candles?: Candle[] };
    if (body.candles && body.candles.length > 0) {
      return { source: body.source ?? "Proxy", candles: body.candles };
    }
  } catch {
    // Static hosts such as GitHub Pages have no /api/klines route.
  }
  return null;
}

async function loadSpotHistory(
  symbol: string,
  interval: Timeframe,
  limit: number,
): Promise<{ source: string; candles: Candle[] } | null> {
  const market = marketById(symbol);
  if (!market || market.kind !== "spot") return null;

  if (market.biquote) {
    try {
      const payload = await fetchJson(
        `https://biquote.io/api/${encodeURIComponent(market.biquote)}/ohlc?interval=${interval}&limit=${Math.min(limit, 500)}`,
      );
      const candles = parseBiquoteOhlc(payload).slice(-limit);
      if (candles.length > 0) return { source: "Spot feed", candles };
    } catch {
      // Fall through to the exchange index when the spot feed is unavailable.
    }
  }

  if (market.okxIndex) {
    try {
      const payload = await fetchJson(
        `https://www.okx.com/api/v5/market/index-candles?instId=${encodeURIComponent(market.okxIndex)}&bar=${toOkxBar(interval)}&limit=${Math.min(limit, 300)}`,
      );
      const candles = parseOkxIndexCandles(payload).slice(-limit);
      if (candles.length > 0) return { source: "OKX index", candles };
    } catch {
      // No further public fallback for this spot symbol.
    }
  }

  return null;
}

export async function loadHistory(
  symbol: string,
  interval: Timeframe,
  limit = 500,
): Promise<{ source: string; candles: Candle[] }> {
  if (marketById(symbol)?.kind === "spot") {
    const spot = await loadSpotHistory(symbol, interval, limit);
    if (spot) return spot;
    throw new Error(`Unable to load ${symbol} candles from the public spot feeds.`);
  }

  const direct = await loadDirectHistory(symbol, interval, limit);
  if (direct) return direct;

  const proxy = await loadProxyHistory(symbol, interval, limit);
  if (proxy) return proxy;

  throw new Error("Unable to load historical candles from public market data.");
}

function connectSocket(
  url: string,
  onOpen: (ws: WebSocket) => void,
  onMessage: (data: unknown) => void,
  onFail: () => void,
): SocketHandle {
  let closed = false;
  let opened = false;
  const ws = new WebSocket(url);
  const failTimer = window.setTimeout(() => {
    if (!opened && !closed) {
      closed = true;
      ws.close();
      onFail();
    }
  }, 6000);

  ws.onopen = () => {
    opened = true;
    window.clearTimeout(failTimer);
    onOpen(ws);
  };
  ws.onmessage = (event) => {
    try {
      onMessage(JSON.parse(String(event.data)));
    } catch {
      // ignore malformed frames
    }
  };
  ws.onerror = () => {
    if (!opened && !closed) {
      closed = true;
      window.clearTimeout(failTimer);
      onFail();
    }
  };
  ws.onclose = () => {
    window.clearTimeout(failTimer);
    if (!closed) {
      closed = true;
      onFail();
    }
  };

  return {
    close: () => {
      closed = true;
      window.clearTimeout(failTimer);
      ws.close();
    },
  };
}

export function startLiveFeed(
  symbol: string,
  interval: Timeframe,
  initial: Candle[],
  handlers: Handlers,
): () => void {
  let candles = initial.slice();
  let stopped = false;
  let socket: SocketHandle | null = null;
  let pollTimer: number | null = null;
  let watchdog: number | null = null;
  let lastTick = Date.now();
  let sourceIndex = 0;

  const emit = (next: Candle[]) => {
    candles = next;
    handlers.onCandles(candles);
  };

  const setStatus = (state: ConnectionState) => handlers.onStatus(state);

  const stopPoll = () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const startPoll = (reason: string) => {
    if (stopped || pollTimer !== null) return;
    setStatus({
      status: "polling",
      source: "REST poll",
      detail: reason,
    });
    const tick = async () => {
      try {
        const latest = await loadHistory(symbol, interval, 5);
        emit(mergeCandles(candles, latest.candles));
        lastTick = Date.now();
        setStatus({
          status: "polling",
          source: latest.source,
          detail: "Live WebSocket unavailable, refreshing from public REST",
        });
      } catch {
        setStatus({
          status: "error",
          source: "REST poll",
          detail: "Could not refresh candles",
        });
      }
    };
    void tick();
    pollTimer = window.setInterval(() => void tick(), 2000);
  };

  const sources: Array<{
    name: string;
    open: (onFail: () => void) => SocketHandle | null;
  }> = [
    {
      name: "Binance Vision",
      open: (onFail) =>
        connectSocket(
          `wss://data-stream.binance.vision/ws/${symbol.toLowerCase()}@kline_${interval}`,
          () => undefined,
          (data) => {
            const next = fromBinanceKline(data);
            if (!next) return;
            lastTick = Date.now();
            emit(upsertCandle(candles, next));
            setStatus({ status: "live", source: "Binance Vision", detail: "Streaming live candles" });
          },
          onFail,
        ),
    },
    {
      name: "Binance",
      open: (onFail) =>
        connectSocket(
          `wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}@kline_${interval}`,
          () => undefined,
          (data) => {
            const next = fromBinanceKline(data);
            if (!next) return;
            lastTick = Date.now();
            emit(upsertCandle(candles, next));
            setStatus({ status: "live", source: "Binance", detail: "Streaming live candles" });
          },
          onFail,
        ),
    },
    {
      name: "Bybit",
      open: (onFail) =>
        connectSocket(
          "wss://stream.bybit.com/v5/public/spot",
          (ws) => {
            ws.send(
              JSON.stringify({
                op: "subscribe",
                args: [`kline.${toBybitInterval(interval)}.${symbol}`],
              }),
            );
          },
          (data) => {
            const topic = (data as { topic?: string; data?: Array<Record<string, unknown>> }).topic;
            const rows = (data as { data?: Array<Record<string, unknown>> }).data;
            if (!topic?.startsWith("kline.") || !rows?.[0]) return;
            const row = rows[0];
            const time = parseNum(row.start);
            const next: Candle = {
              time: Math.floor(time / 1000),
              open: parseNum(row.open),
              high: parseNum(row.high),
              low: parseNum(row.low),
              close: parseNum(row.close),
              volume: parseNum(row.volume),
            };
            if (![next.time, next.open, next.high, next.low, next.close].every(Number.isFinite)) return;
            lastTick = Date.now();
            emit(upsertCandle(candles, next));
            setStatus({ status: "live", source: "Bybit", detail: "Streaming live candles" });
          },
          onFail,
        ),
    },
    {
      name: "OKX",
      open: (onFail) =>
        connectSocket(
          "wss://ws.okx.com:443/ws/v5/business",
          (ws) => {
            ws.send(
              JSON.stringify({
                op: "subscribe",
                args: [{ channel: toOkxCandleChannel(interval), instId: toOkxInstId(symbol) }],
              }),
            );
          },
          (data) => {
            const rows = (data as { data?: unknown }).data;
            if (!Array.isArray(rows) || !Array.isArray(rows[0])) return;
            const row = rows[0] as unknown[];
            const next: Candle = {
              time: Math.floor(parseNum(row[0]) / 1000),
              open: parseNum(row[1]),
              high: parseNum(row[2]),
              low: parseNum(row[3]),
              close: parseNum(row[4]),
              volume: parseNum(row[5]),
            };
            if (![next.time, next.open, next.high, next.low, next.close].every(Number.isFinite)) return;
            lastTick = Date.now();
            emit(upsertCandle(candles, next));
            setStatus({ status: "live", source: "OKX", detail: "Streaming live candles" });
          },
          onFail,
        ),
    },
    {
      name: "Gate",
      open: (onFail) =>
        connectSocket(
          "wss://api.gateio.ws/ws/v4/",
          (ws) => {
            ws.send(
              JSON.stringify({
                time: Math.floor(Date.now() / 1000),
                channel: "spot.candlesticks",
                event: "subscribe",
                payload: [interval, toGatePair(symbol)],
              }),
            );
          },
          (data) => {
            const result = (data as { result?: Record<string, unknown> }).result;
            if (!result || typeof result !== "object" || !("t" in result)) return;
            const next: Candle = {
              time: parseNum(result.t),
              open: parseNum(result.o),
              high: parseNum(result.h),
              low: parseNum(result.l),
              close: parseNum(result.c),
              volume: parseNum(result.v),
            };
            if (![next.time, next.open, next.high, next.low, next.close].every(Number.isFinite)) return;
            lastTick = Date.now();
            emit(upsertCandle(candles, next));
            setStatus({ status: "live", source: "Gate", detail: "Streaming live candles" });
          },
          onFail,
        ),
    },
    {
      name: "Kraken",
      open: (onFail) => {
        const pair = toKrakenPair(symbol);
        if (!pair) {
          onFail();
          return null;
        }
        return connectSocket(
          "wss://ws.kraken.com/v2",
          (ws) => {
            ws.send(
              JSON.stringify({
                method: "subscribe",
                params: {
                  channel: "ohlc",
                  symbol: [pair.replace("XBT", "BTC").replace("USD", "/USD")],
                  interval: toKrakenInterval(interval),
                },
              }),
            );
          },
          (data) => {
            const channel = (data as { channel?: string; data?: Array<Record<string, unknown>> }).channel;
            const rows = (data as { data?: Array<Record<string, unknown>> }).data;
            if (channel !== "ohlc" || !rows?.[0]) return;
            const row = rows[0];
            const stamp = Date.parse(String(row.interval_begin ?? row.timestamp ?? ""));
            const next: Candle = {
              time: Math.floor(stamp / 1000),
              open: parseNum(row.open),
              high: parseNum(row.high),
              low: parseNum(row.low),
              close: parseNum(row.close),
              volume: parseNum(row.volume),
            };
            if (![next.time, next.open, next.high, next.low, next.close].every(Number.isFinite)) return;
            lastTick = Date.now();
            emit(upsertCandle(candles, next));
            setStatus({ status: "live", source: "Kraken", detail: "Streaming live candles" });
          },
          onFail,
        );
      },
    },
  ];

  const tryNext = () => {
    if (stopped) return;
    socket?.close();
    socket = null;
    if (sourceIndex >= sources.length) {
      startPoll("All public WebSocket sources failed");
      return;
    }
    const source = sources[sourceIndex];
    sourceIndex += 1;
    setStatus({
      status: "connecting",
      source: source.name,
      detail: `Connecting to ${source.name}`,
    });
    let failed = false;
    const onFail = () => {
      if (failed || stopped) return;
      failed = true;
      tryNext();
    };
    socket = source.open(onFail);
    if (!socket) onFail();
  };

  if (marketById(symbol)?.kind === "spot") {
    setStatus({
      status: "polling",
      source: "Spot feed",
      detail: "Refreshing spot candles",
    });
    const tick = async () => {
      try {
        const latest = await loadHistory(symbol, interval, 8);
        emit(mergeCandles(candles, latest.candles));
        lastTick = Date.now();
        setStatus({
          status: "polling",
          source: latest.source,
          detail: "Refreshing live spot candles",
        });
      } catch {
        setStatus({
          status: "error",
          source: "Spot feed",
          detail: "Could not refresh spot candles",
        });
      }
    };
    void tick();
    pollTimer = window.setInterval(() => void tick(), 5000);
    return () => {
      stopped = true;
      stopPoll();
    };
  }

  setStatus({ status: "connecting", source: "Public feeds", detail: "Opening live stream" });
  tryNext();

  watchdog = window.setInterval(() => {
    if (stopped) return;
    if (Date.now() - lastTick > 20000 && pollTimer === null) {
      socket?.close();
      socket = null;
      sourceIndex = 0;
      startPoll("Live stream stalled");
    }
  }, 5000);

  return () => {
    stopped = true;
    socket?.close();
    stopPoll();
    if (watchdog !== null) window.clearInterval(watchdog);
  };
}
