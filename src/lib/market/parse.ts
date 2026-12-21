import type { Candle } from "../types";

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function candle(
  timeMs: number,
  open: unknown,
  high: unknown,
  low: unknown,
  close: unknown,
  volume: unknown,
): Candle | null {
  const o = num(open);
  const h = num(high);
  const l = num(low);
  const c = num(close);
  const v = num(volume);
  if (![timeMs, o, h, l, c].every(Number.isFinite)) return null;
  if (h < l) return null;
  return {
    time: Math.floor(timeMs / 1000),
    open: o,
    high: h,
    low: l,
    close: c,
    volume: Number.isFinite(v) ? v : 0,
  };
}

export function parseBinanceKlines(payload: unknown): Candle[] {
  if (!Array.isArray(payload)) return [];
  const out: Candle[] = [];
  for (const row of payload) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const item = candle(num(row[0]), row[1], row[2], row[3], row[4], row[5]);
    if (item) out.push(item);
  }
  return out;
}

export function parseOkxCandles(payload: unknown): Candle[] {
  const data =
    payload && typeof payload === "object" && "data" in payload
      ? (payload as { data: unknown }).data
      : payload;
  if (!Array.isArray(data)) return [];
  const out: Candle[] = [];
  for (const row of data) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const item = candle(num(row[0]), row[1], row[2], row[3], row[4], row[5]);
    if (item) out.push(item);
  }
  return out.sort((a, b) => a.time - b.time);
}

export function parseBybitKlines(payload: unknown): Candle[] {
  const list =
    payload &&
    typeof payload === "object" &&
    "result" in payload &&
    (payload as { result?: { list?: unknown } }).result?.list;
  if (!Array.isArray(list)) return [];
  const out: Candle[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const item = candle(num(row[0]), row[1], row[2], row[3], row[4], row[5]);
    if (item) out.push(item);
  }
  return out.sort((a, b) => a.time - b.time);
}

export function parseGateCandles(payload: unknown): Candle[] {
  if (!Array.isArray(payload)) return [];
  const out: Candle[] = [];
  for (const row of payload) {
    if (!Array.isArray(row) || row.length < 6) continue;
    // [timestamp, quote volume, close, high, low, open, base volume]
    const item = candle(num(row[0]) * 1000, row[5], row[3], row[4], row[2], row[6] ?? row[1]);
    if (item) out.push(item);
  }
  return out.sort((a, b) => a.time - b.time);
}

export function parseKrakenOhlc(payload: unknown): Candle[] {
  if (!payload || typeof payload !== "object") return [];
  const result = (payload as { result?: Record<string, unknown> }).result;
  if (!result) return [];
  const key = Object.keys(result).find((k) => k !== "last");
  if (!key) return [];
  const rows = result[key];
  if (!Array.isArray(rows)) return [];
  const out: Candle[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 7) continue;
    const item = candle(num(row[0]) * 1000, row[1], row[2], row[3], row[4], row[6]);
    if (item) out.push(item);
  }
  return out;
}

export function parseOkxIndexCandles(payload: unknown): Candle[] {
  const data =
    payload && typeof payload === "object" && "data" in payload
      ? (payload as { data: unknown }).data
      : payload;
  if (!Array.isArray(data)) return [];
  const out: Candle[] = [];
  for (const row of data) {
    if (!Array.isArray(row) || row.length < 5) continue;
    // Index rows are [time, open, high, low, close, confirm]. Confirm is not volume.
    const item = candle(num(row[0]), row[1], row[2], row[3], row[4], 0);
    if (item) out.push(item);
  }
  return out.sort((a, b) => a.time - b.time);
}

export function parseBiquoteOhlc(payload: unknown): Candle[] {
  if (!payload || typeof payload !== "object" || !("bars" in payload)) return [];
  const bars = (payload as { bars: unknown }).bars;
  if (!Array.isArray(bars)) return [];
  const out: Candle[] = [];
  for (const bar of bars) {
    if (!bar || typeof bar !== "object") continue;
    const row = bar as Record<string, unknown>;
    const stamp = Date.parse(String(row.openTime ?? ""));
    const item = candle(stamp, row.open, row.high, row.low, row.close, row.tickVolume ?? row.volume ?? 0);
    if (item) out.push(item);
  }
  return out.sort((a, b) => a.time - b.time);
}

export function mergeCandles(base: Candle[], incoming: Candle[]): Candle[] {
  const map = new Map<number, Candle>();
  for (const c of base) map.set(c.time, c);
  for (const c of incoming) map.set(c.time, c);
  return [...map.values()].sort((a, b) => a.time - b.time);
}

export function upsertCandle(base: Candle[], next: Candle): Candle[] {
  if (base.length === 0) return [next];
  const last = base[base.length - 1];
  if (next.time === last.time) {
    const copy = base.slice();
    copy[copy.length - 1] = next;
    return copy;
  }
  if (next.time > last.time) return [...base, next];
  return mergeCandles(base, [next]);
}
