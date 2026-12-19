import type { Timeframe } from "../types";

export const DEFAULT_SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "PAXGUSDT"] as const;

export const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "4h"];

export const SYMBOL_RE = /^[A-Z0-9]{5,20}$/;

export const INTERVAL_MS: Record<Timeframe, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
};

export function isTimeframe(value: string): value is Timeframe {
  return (TIMEFRAMES as string[]).includes(value);
}

export function normalizeSymbol(raw: string): string | null {
  const symbol = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!SYMBOL_RE.test(symbol)) return null;
  return symbol;
}

export function toOkxInstId(symbol: string): string {
  if (symbol.endsWith("USDT")) return `${symbol.slice(0, -4)}-USDT`;
  if (symbol.endsWith("USD")) return `${symbol.slice(0, -3)}-USD`;
  return symbol;
}

export function toGatePair(symbol: string): string {
  if (symbol.endsWith("USDT")) return `${symbol.slice(0, -4)}_USDT`;
  if (symbol.endsWith("USD")) return `${symbol.slice(0, -3)}_USD`;
  return symbol;
}

export function toBybitInterval(tf: Timeframe): string {
  switch (tf) {
    case "1m":
      return "1";
    case "5m":
      return "5";
    case "15m":
      return "15";
    case "1h":
      return "60";
    case "4h":
      return "240";
  }
}

export function toOkxBar(tf: Timeframe): string {
  switch (tf) {
    case "1m":
      return "1m";
    case "5m":
      return "5m";
    case "15m":
      return "15m";
    case "1h":
      return "1H";
    case "4h":
      return "4H";
  }
}

export function toOkxCandleChannel(tf: Timeframe): string {
  return `candle${toOkxBar(tf)}`;
}

export function toKrakenInterval(tf: Timeframe): number {
  switch (tf) {
    case "1m":
      return 1;
    case "5m":
      return 5;
    case "15m":
      return 15;
    case "1h":
      return 60;
    case "4h":
      return 240;
  }
}

export function toKrakenPair(symbol: string): string | null {
  const map: Record<string, string> = {
    BTCUSDT: "XBTUSD",
    ETHUSDT: "ETHUSD",
    SOLUSDT: "SOLUSD",
    PAXGUSDT: "PAXGUSD",
    BTCUSD: "XBTUSD",
    ETHUSD: "ETHUSD",
    SOLUSD: "SOLUSD",
    PAXGUSD: "PAXGUSD",
  };
  return map[symbol] ?? null;
}

export function formatPrice(price: number, symbol: string): string {
  const abs = Math.abs(price);
  let digits = 2;
  if (symbol.startsWith("SOL") || abs < 10) digits = 3;
  if (abs < 1) digits = 5;
  if (abs >= 1000) digits = 2;
  return price.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
