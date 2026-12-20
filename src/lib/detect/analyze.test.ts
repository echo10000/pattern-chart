import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../types";
import { analyzeMarket, findSwings } from "./analyze";

function c(
  time: number,
  open: number,
  high: number,
  low: number,
  close: number,
): Candle {
  return { time, open, high, low, close, volume: 10 };
}

function series(rows: Array<[number, number, number, number]>): Candle[] {
  return rows.map((row, index) => c(1_700_000_000 + index * 60, row[0], row[1], row[2], row[3]));
}

describe("pattern detectors", () => {
  it("finds confirmed swing highs and lows", () => {
    const candles = series([
      [10, 11, 9, 10],
      [10, 11, 9, 10.2],
      [10.2, 11, 9.1, 10.1],
      [10.1, 14, 10, 13.5],
      [13.5, 13.6, 12, 12.2],
      [12.2, 12.4, 11.8, 12],
      [12, 12.1, 8, 8.4],
      [8.4, 9, 8.2, 8.8],
      [8.8, 9.2, 8.5, 9],
      [9, 9.3, 8.7, 9.1],
    ]);
    const swings = findSwings(candles, 2);
    assert.ok(swings.some((swing) => swing.kind === "high" && swing.price === 14));
    assert.ok(swings.some((swing) => swing.kind === "low" && swing.price === 8));
  });

  it("labels a bullish fair value gap from a three-candle imbalance", () => {
    const candles = series([
      [10, 10.4, 9.8, 10.2],
      [10.2, 10.5, 10.0, 10.3],
      [10.3, 10.6, 10.1, 10.4],
      [10.4, 10.7, 10.2, 10.5],
      [10.5, 12.8, 10.4, 12.6],
      [12.6, 13.2, 12.4, 13.0],
      [13.0, 13.1, 12.7, 12.9],
      [12.9, 13.0, 12.6, 12.8],
      [12.8, 12.9, 12.5, 12.7],
      [12.7, 12.85, 12.55, 12.7],
      [12.7, 12.8, 12.5, 12.6],
      [12.6, 12.75, 12.45, 12.55],
      [12.55, 12.7, 12.4, 12.5],
      [12.5, 12.65, 12.35, 12.5],
      [12.5, 12.6, 12.3, 12.45],
      [12.45, 12.55, 12.25, 12.4],
      [12.4, 12.5, 12.2, 12.35],
      [12.35, 12.45, 12.15, 12.3],
      [12.3, 12.4, 12.1, 12.25],
      [12.25, 12.35, 12.05, 12.2],
      [12.2, 12.3, 12.0, 12.15],
    ]);
    const result = analyzeMarket(candles);
    const fvg = result.items.find((item) => item.title === "Bullish FVG");
    assert.ok(fvg, "expected a bullish FVG");
    assert.equal(fvg?.priceLow, 10.7);
    assert.equal(fvg?.priceHigh, 12.4);
  });

  it("detects a bullish engulfing candle", () => {
    const rows: Array<[number, number, number, number]> = [];
    for (let i = 0; i < 18; i += 1) {
      rows.push([10 + i * 0.01, 10.2 + i * 0.01, 9.9 + i * 0.01, 10.05 + i * 0.01]);
    }
    rows.push([10.4, 10.45, 10.0, 10.05]);
    rows.push([10.0, 10.7, 9.95, 10.6]);
    rows.push([10.6, 10.7, 10.5, 10.55]);
    const result = analyzeMarket(series(rows));
    assert.ok(result.items.some((item) => item.title === "Bullish Engulfing"));
  });

  it("marks a sell-side liquidity sweep", () => {
    const candles = series([
      [10, 10.3, 9.8, 10.1],
      [10.1, 10.4, 9.9, 10.2],
      [10.2, 10.3, 9.7, 9.9],
      [9.9, 10.0, 9.2, 9.4],
      [9.4, 9.6, 9.3, 9.5],
      [9.5, 9.7, 9.35, 9.55],
      [9.55, 9.8, 9.4, 9.7],
      [9.7, 9.9, 9.5, 9.6],
      [9.6, 9.7, 9.0, 9.45],
      [9.45, 9.6, 9.3, 9.5],
      [9.5, 9.7, 9.4, 9.55],
      [9.55, 9.65, 9.35, 9.5],
      [9.5, 9.6, 9.3, 9.4],
      [9.4, 9.5, 9.2, 9.35],
      [9.35, 9.45, 9.15, 9.3],
      [9.3, 9.4, 9.1, 9.25],
      [9.25, 9.35, 9.05, 9.2],
      [9.2, 9.3, 9.0, 9.15],
      [9.15, 9.25, 8.95, 9.1],
      [9.1, 9.2, 8.9, 9.05],
      [9.05, 9.15, 8.95, 9.1],
    ]);
    const result = analyzeMarket(candles);
    assert.ok(result.items.some((item) => item.title === "Sell-side Sweep"));
  });

  it("returns active entry collections from market analysis", () => {
    const candles = series([
      [10, 10.3, 9.8, 10.1],
      [10.1, 10.4, 9.9, 10.2],
      [10.2, 10.3, 9.7, 9.9],
      [9.9, 10.0, 9.2, 9.4],
      [9.4, 9.6, 9.3, 9.5],
      [9.5, 9.7, 9.35, 9.55],
      [9.55, 9.8, 9.4, 9.7],
      [9.7, 9.9, 9.5, 9.6],
      [9.6, 9.7, 9.0, 9.45],
      [9.45, 9.6, 9.3, 9.5],
      [9.5, 9.7, 9.4, 9.55],
      [9.55, 9.65, 9.35, 9.5],
      [9.5, 9.6, 9.3, 9.4],
      [9.4, 9.5, 9.2, 9.35],
      [9.35, 9.45, 9.15, 9.3],
      [9.3, 9.4, 9.1, 9.25],
      [9.25, 9.35, 9.05, 9.2],
      [9.2, 9.3, 9.0, 9.15],
      [9.15, 9.25, 8.95, 9.1],
      [9.1, 9.2, 8.9, 9.05],
      [9.05, 9.15, 8.95, 9.1],
    ]);
    const result = analyzeMarket(candles);
    assert.ok(Array.isArray(result.activeEntries));
    if (result.latestEntry) {
      assert.ok(result.latestEntry.title === "Possible buy" || result.latestEntry.title === "Possible sell");
      assert.ok(result.latestEntry.invalidation);
    }
  });
});
