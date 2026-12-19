import type { Candle } from "../types";

export function body(c: Candle): number {
  return Math.abs(c.close - c.open);
}

export function range(c: Candle): number {
  return Math.max(c.high - c.low, 0);
}

export function upperWick(c: Candle): number {
  return c.high - Math.max(c.open, c.close);
}

export function lowerWick(c: Candle): number {
  return Math.min(c.open, c.close) - c.low;
}

export function isBull(c: Candle): boolean {
  return c.close > c.open;
}

export function isBear(c: Candle): boolean {
  return c.close < c.open;
}

export function atr(candles: Candle[], period = 14): number {
  if (candles.length < 2) return 0;
  const start = Math.max(1, candles.length - period);
  let sum = 0;
  let count = 0;
  for (let i = start; i < candles.length; i += 1) {
    const prev = candles[i - 1];
    const cur = candles[i];
    const tr = Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close));
    sum += tr;
    count += 1;
  }
  return count === 0 ? 0 : sum / count;
}

export function pct(a: number, b: number): number {
  if (b === 0) return 0;
  return Math.abs(a - b) / Math.abs(b);
}
