import type {
  AnalysisResult,
  Bias,
  Candle,
  DetectedItem,
  SwingPoint,
} from "../types";
import { atr, body, isBear, isBull, lowerWick, pct, range, upperWick } from "./math";

/** Enough decimals for forex, yen pairs, gold, and crypto without changing detection. */
function px(price: number): string {
  const abs = Math.abs(price);
  const digits = abs >= 1000 ? 2 : abs >= 100 ? 3 : abs >= 1 ? 5 : abs >= 0.1 ? 5 : 6;
  return price.toFixed(digits);
}

const SWING_LOOKBACK = 3;

function closedCount(candles: Candle[]): number {
  return Math.max(0, candles.length - 1);
}

export function findSwings(candles: Candle[], lookback = SWING_LOOKBACK): SwingPoint[] {
  const swings: SwingPoint[] = [];
  const lastConfirmable = closedCount(candles) - lookback;
  for (let i = lookback; i < lastConfirmable; i += 1) {
    const high = candles[i].high;
    const low = candles[i].low;
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= lookback; k += 1) {
      if (candles[i - k].high >= high || candles[i + k].high > high) isHigh = false;
      if (candles[i - k].low <= low || candles[i + k].low < low) isLow = false;
    }
    if (isHigh) {
      swings.push({ index: i, time: candles[i].time, price: high, kind: "high" });
    }
    if (isLow) {
      swings.push({ index: i, time: candles[i].time, price: low, kind: "low" });
    }
  }
  return swings;
}

function detectFvgs(candles: Candle[]): DetectedItem[] {
  const items: DetectedItem[] = [];
  const last = candles.length - 1;
  for (let i = 2; i <= last; i += 1) {
    const left = candles[i - 2];
    const right = candles[i];
    if (right.low > left.high) {
      const top = right.low;
      const bottom = left.high;
      let filledAt: number | null = null;
      for (let j = i + 1; j <= last; j += 1) {
        if (candles[j].low <= bottom) {
          filledAt = j;
          break;
        }
      }
      if (filledAt !== null && last - filledAt > 8) continue;
      items.push({
        id: `fvg-bull-${right.time}`,
        kind: "fvg",
        layer: "fvg",
        title: "Bullish FVG",
        bias: "bullish",
        time: left.time,
        endTime: filledAt !== null ? candles[filledAt].time : candles[last].time,
        price: (top + bottom) / 2,
        priceHigh: top,
        priceLow: bottom,
        what: "A bullish fair value gap is a three-candle imbalance where the third candle’s low stays above the first candle’s high, leaving an untraded pocket.",
        why:
          filledAt === null
            ? `Candle ${i - 1} displaced higher so ${px(left.high)} to ${px(top)} was not traded. The gap is still unfilled, so it remains an active bullish imbalance.`
            : `The gap formed between ${px(bottom)} and ${px(top)}, then later price traded back through the gap low and filled it.`,
        active: filledAt === null,
      });
    }
    if (right.high < left.low) {
      const top = left.low;
      const bottom = right.high;
      let filledAt: number | null = null;
      for (let j = i + 1; j <= last; j += 1) {
        if (candles[j].high >= top) {
          filledAt = j;
          break;
        }
      }
      if (filledAt !== null && last - filledAt > 8) continue;
      items.push({
        id: `fvg-bear-${right.time}`,
        kind: "fvg",
        layer: "fvg",
        title: "Bearish FVG",
        bias: "bearish",
        time: left.time,
        endTime: filledAt !== null ? candles[filledAt].time : candles[last].time,
        price: (top + bottom) / 2,
        priceHigh: top,
        priceLow: bottom,
        what: "A bearish fair value gap is a three-candle imbalance where the third candle’s high stays below the first candle’s low.",
        why:
          filledAt === null
            ? `Candle ${i - 1} displaced lower so ${px(bottom)} to ${px(top)} was not traded. The gap is still unfilled, so it remains an active bearish imbalance.`
            : `The gap formed between ${px(bottom)} and ${px(top)}, then later price traded back through the gap high and filled it.`,
        active: filledAt === null,
      });
    }
  }
  return items.filter((item) => item.active).slice(-4);
}

type StructureEvent = DetectedItem & { breakIndex: number; swingIndex: number };

function detectStructure(candles: Candle[], swings: SwingPoint[]): {
  items: DetectedItem[];
  events: StructureEvent[];
  bias: Bias | "neutral";
} {
  const items: DetectedItem[] = [];
  const events: StructureEvent[] = [];
  let bias: Bias | "neutral" = "neutral";
  let lastHigh: SwingPoint | null = null;
  let lastLow: SwingPoint | null = null;
  let swingCursor = 0;
  const lastClosed = closedCount(candles) - 1;

  for (let i = 0; i <= lastClosed; i += 1) {
    while (swingCursor < swings.length && swings[swingCursor].index + SWING_LOOKBACK <= i) {
      const swing = swings[swingCursor];
      if (swing.kind === "high") lastHigh = swing;
      else lastLow = swing;
      swingCursor += 1;
    }

    const close = candles[i].close;
    if (lastHigh && close > lastHigh.price && i > lastHigh.index) {
      const kind = bias === "bearish" ? "choch" : "bos";
      const title = kind === "choch" ? "CHoCH" : "BOS";
      const event: StructureEvent = {
        id: `${kind}-bull-${candles[i].time}-${lastHigh.time}`,
        kind,
        layer: "structure",
        title: `${title} ↑`,
        bias: "bullish",
        time: lastHigh.time,
        endTime: candles[i].time,
        price: lastHigh.price,
        breakIndex: i,
        swingIndex: lastHigh.index,
        what:
          kind === "choch"
            ? "Change of Character (CHoCH) is the first close through the last opposing swing, signaling that the prior trend may be ending."
            : "Break of Structure (BOS) is a close through the last swing in the direction of the current trend, confirming continuation.",
        why: `Close ${px(close)} broke the swing high at ${px(lastHigh.price)}. Prior bias was ${bias}, so this printed a bullish ${title}.`,
        active: lastClosed - i <= 30,
      };
      events.push(event);
      items.push(event);
      bias = "bullish";
      lastHigh = null;
    } else if (lastLow && close < lastLow.price && i > lastLow.index) {
      const kind = bias === "bullish" ? "choch" : "bos";
      const title = kind === "choch" ? "CHoCH" : "BOS";
      const event: StructureEvent = {
        id: `${kind}-bear-${candles[i].time}-${lastLow.time}`,
        kind,
        layer: "structure",
        title: `${title} ↓`,
        bias: "bearish",
        time: lastLow.time,
        endTime: candles[i].time,
        price: lastLow.price,
        breakIndex: i,
        swingIndex: lastLow.index,
        what:
          kind === "choch"
            ? "Change of Character (CHoCH) is the first close through the last opposing swing, signaling that the prior trend may be ending."
            : "Break of Structure (BOS) is a close through the last swing in the direction of the current trend, confirming continuation.",
        why: `Close ${px(close)} broke the swing low at ${px(lastLow.price)}. Prior bias was ${bias}, so this printed a bearish ${title}.`,
        active: lastClosed - i <= 30,
      };
      events.push(event);
      items.push(event);
      bias = "bearish";
      lastLow = null;
    }
  }

  const swingLabels: DetectedItem[] = swings.slice(-4).map((swing) => ({
    id: `swing-${swing.kind}-${swing.time}`,
    kind: "swing",
    layer: "structure",
    title: swing.kind === "high" ? "Swing High" : "Swing Low",
    bias: swing.kind === "high" ? "bearish" : "bullish",
    time: swing.time,
    price: swing.price,
    what:
      swing.kind === "high"
        ? "A swing high is a local peak with lower highs on both sides."
        : "A swing low is a local trough with higher lows on both sides.",
    why: `Confirmed with ${SWING_LOOKBACK} candles on each side at ${px(swing.price)}.`,
  }));

  return {
    items: [...swingLabels, ...items.slice(-5)],
    events,
    bias,
  };
}

function detectOrderBlocks(candles: Candle[], events: StructureEvent[]): DetectedItem[] {
  const items: DetectedItem[] = [];
  const volatility = atr(candles);
  const last = candles.length - 1;

  for (const event of events) {
    if (event.kind !== "bos" && event.kind !== "choch") continue;
    const impulse = Math.abs(candles[event.breakIndex].close - candles[event.swingIndex].close);
    if (volatility > 0 && impulse < volatility * 0.8) continue;

    let obIndex = -1;
    for (let i = event.breakIndex - 1; i >= Math.max(0, event.breakIndex - 12); i -= 1) {
      if (event.bias === "bullish" && isBear(candles[i])) {
        obIndex = i;
        break;
      }
      if (event.bias === "bearish" && isBull(candles[i])) {
        obIndex = i;
        break;
      }
    }
    if (obIndex < 0) continue;

    const ob = candles[obIndex];
    let mitigatedAt: number | null = null;
    let leftZone = false;
    for (let j = event.breakIndex; j <= last; j += 1) {
      if (event.bias === "bullish") {
        if (candles[j].low > ob.high) leftZone = true;
        if (leftZone && candles[j].low <= ob.high) {
          mitigatedAt = j;
          break;
        }
        if (candles[j].close < ob.low) {
          mitigatedAt = j;
          break;
        }
      } else {
        if (candles[j].high < ob.low) leftZone = true;
        if (leftZone && candles[j].high >= ob.low) {
          mitigatedAt = j;
          break;
        }
        if (candles[j].close > ob.high) {
          mitigatedAt = j;
          break;
        }
      }
    }

    if (mitigatedAt !== null && last - mitigatedAt > 10) continue;

    items.push({
      id: `ob-${event.bias}-${ob.time}`,
      kind: "orderBlock",
      layer: "orderBlocks",
      title: event.bias === "bullish" ? "Bullish OB" : "Bearish OB",
      bias: event.bias,
      time: ob.time,
      endTime: mitigatedAt !== null ? candles[mitigatedAt].time : candles[last].time,
      price: (ob.high + ob.low) / 2,
      priceHigh: ob.high,
      priceLow: ob.low,
      what:
        event.bias === "bullish"
          ? "A bullish order block is the last down-close candle before an impulsive bullish structure break."
          : "A bearish order block is the last up-close candle before an impulsive bearish structure break.",
      why: `The ${event.title} at ${event.endTime ? new Date(event.endTime * 1000).toISOString() : ""} followed this candle. Zone ${px(ob.low)}–${px(ob.high)}${mitigatedAt === null ? " is still unmitigated." : " was later revisited."}`,
      active: mitigatedAt === null,
    });
  }

  const unique = new Map<string, DetectedItem>();
  for (const item of items) unique.set(item.id, item);
  const all = [...unique.values()];
  return all.filter((item) => item.active).slice(-3);
}

function detectLiquidity(candles: Candle[], swings: SwingPoint[]): DetectedItem[] {
  const items: DetectedItem[] = [];
  const lastClosed = closedCount(candles) - 1;

  for (const swing of swings) {
    for (let i = swing.index + 1; i <= lastClosed; i += 1) {
      const c = candles[i];
      if (swing.kind === "high" && c.high > swing.price && c.close < swing.price) {
        items.push({
          id: `liq-high-${c.time}-${swing.time}`,
          kind: "liquidity",
          layer: "liquidity",
          title: "Buy-side Sweep",
          bias: "bearish",
          time: c.time,
          price: c.high,
          priceHigh: c.high,
          priceLow: swing.price,
          what: "A buy-side liquidity sweep wicks above a prior swing high and then closes back below that high.",
          why: `Wick reached ${px(c.high)}, above swing high ${px(swing.price)}, and the candle closed back at ${px(c.close)}.`,
          active: lastClosed - i <= 20,
        });
        break;
      }
      if (swing.kind === "high" && c.close > swing.price) break;
      if (swing.kind === "low" && c.low < swing.price && c.close > swing.price) {
        items.push({
          id: `liq-low-${c.time}-${swing.time}`,
          kind: "liquidity",
          layer: "liquidity",
          title: "Sell-side Sweep",
          bias: "bullish",
          time: c.time,
          price: c.low,
          priceHigh: swing.price,
          priceLow: c.low,
          what: "A sell-side liquidity sweep wicks below a prior swing low and then closes back above that low.",
          why: `Wick reached ${px(c.low)}, below swing low ${px(swing.price)}, and the candle closed back at ${px(c.close)}.`,
          active: lastClosed - i <= 20,
        });
        break;
      }
      if (swing.kind === "low" && c.close < swing.price) break;
    }
  }

  return items.slice(-4);
}

function detectSupportResistance(swings: SwingPoint[], candles: Candle[]): DetectedItem[] {
  if (candles.length === 0) return [];
  const lastPrice = candles[candles.length - 1].close;
  const tolerance = Math.max(lastPrice * 0.0015, atr(candles) * 0.2);
  const clusters: { prices: number[]; times: number[]; kinds: Array<"high" | "low"> }[] = [];

  for (const swing of swings) {
    const cluster = clusters.find((group) => Math.abs(group.prices[0] - swing.price) <= tolerance);
    if (cluster) {
      cluster.prices.push(swing.price);
      cluster.times.push(swing.time);
      cluster.kinds.push(swing.kind);
    } else {
      clusters.push({ prices: [swing.price], times: [swing.time], kinds: [swing.kind] });
    }
  }

  return clusters
    .filter((cluster) => cluster.prices.length >= 2)
    .map((cluster) => {
      const price = cluster.prices.reduce((sum, value) => sum + value, 0) / cluster.prices.length;
      const highs = cluster.kinds.filter((kind) => kind === "high").length;
      const lows = cluster.kinds.filter((kind) => kind === "low").length;
      const title = highs > 0 && lows > 0 ? "Support / Resistance" : highs > 0 ? "Resistance" : "Support";
      return {
        id: `sr-${cluster.times[0]}-${px(price)}`,
        kind: "sr" as const,
        layer: "sr" as const,
        title,
        bias: (title === "Support" ? "bullish" : title === "Resistance" ? "bearish" : "neutral") as DetectedItem["bias"],
        time: cluster.times[0],
        endTime: candles[candles.length - 1].time,
        price,
        what: "Support and resistance are prices where swing highs or lows clustered more than once.",
        why: `${cluster.prices.length} swing touches clustered within ${px(tolerance)} of ${px(price)}.`,
        active: true,
      };
    })
    .sort((a, b) => Math.abs(a.price - lastPrice) - Math.abs(b.price - lastPrice))
    .slice(0, 3);
}

function detectCandles(candles: Candle[]): DetectedItem[] {
  const items: DetectedItem[] = [];
  const start = Math.max(1, candles.length - 40);
  const volatility = atr(candles);

  for (let i = start; i < candles.length; i += 1) {
    const cur = candles[i];
    const prev = candles[i - 1];
    const curRange = range(cur);
    if (curRange <= 0) continue;
    if (volatility > 0 && curRange < volatility * 0.25) continue;

    const curBody = body(cur);
    const labels: Array<{ title: string; bias: Bias | "neutral"; why: string }> = [];

    if (isBear(prev) && isBull(cur) && cur.open <= prev.close && cur.close >= prev.open && curBody > body(prev)) {
      labels.push({
        title: "Bullish Engulfing",
        bias: "bullish",
        why: "The bullish body fully engulfed the previous bearish body.",
      });
    }
    if (isBull(prev) && isBear(cur) && cur.open >= prev.close && cur.close <= prev.open && curBody > body(prev)) {
      labels.push({
        title: "Bearish Engulfing",
        bias: "bearish",
        why: "The bearish body fully engulfed the previous bullish body.",
      });
    }
    if (lowerWick(cur) >= curBody * 2 && upperWick(cur) <= curBody * 0.6 && curBody / curRange <= 0.4) {
      labels.push({
        title: "Hammer / Pin Bar",
        bias: "bullish",
        why: "The lower wick is at least twice the body and the close finished near the high.",
      });
    }
    if (upperWick(cur) >= curBody * 2 && lowerWick(cur) <= curBody * 0.6 && curBody / curRange <= 0.4) {
      labels.push({
        title: "Shooting Star",
        bias: "bearish",
        why: "The upper wick is at least twice the body and the close finished near the low.",
      });
    }
    if (curBody / curRange <= 0.1) {
      labels.push({
        title: "Doji",
        bias: "neutral",
        why: "Open and close are nearly equal, so the body is 10% or less of the candle range.",
      });
    }

    for (const label of labels) {
      items.push({
        id: `candle-${label.title}-${cur.time}`,
        kind: "candle",
        layer: "candles",
        title: label.title,
        bias: label.bias,
        time: cur.time,
        price: label.bias === "bearish" ? cur.high : cur.low,
        what: `${label.title} is a single- or two-candle reversal/indecision pattern read from open, high, low, and close.`,
        why: label.why,
        active: candles.length - 1 - i <= 12,
      });
    }
  }

  return items.slice(-5);
}

function zoneTouched(candle: Candle, low: number, high: number): boolean {
  return candle.low <= high && candle.high >= low;
}

function entryStrength(reasons: string[], side: Bias, bias: Bias | "neutral"): number {
  let score = reasons.length;
  if (side === bias) score += 3;
  if (reasons.some((reason) => reason.includes("trend") || reason.includes("broke"))) score += 2;
  if (reasons.some((reason) => reason.includes("sweep") || reason.includes("dipped") || reason.includes("poked"))) {
    score += 2;
  }
  if (reasons.some((reason) => reason.includes("confirmed") || reason.includes("candle"))) score += 1;
  return score;
}

function buildEntry(
  side: Bias,
  trigger: Candle,
  entry: number,
  stopLoss: number,
  reasons: string[],
  what: string,
  bias: Bias | "neutral",
): DetectedItem | null {
  if (side === "bullish" && !(stopLoss < entry)) return null;
  if (side === "bearish" && !(stopLoss > entry)) return null;
  const risk = Math.abs(entry - stopLoss);
  if (risk / entry < 0.0004 || risk / entry > 0.035) return null;
  const takeProfit = side === "bullish" ? entry + risk * 2 : entry - risk * 2;
  return {
    id: `entry-${side}-${trigger.time}`,
    kind: "entry",
    layer: "entries",
    title: side === "bullish" ? "Possible buy" : "Possible sell",
    bias: side,
    time: trigger.time,
    price: entry,
    what,
    why: reasons.join(" "),
    reasons,
    invalidation:
      side === "bullish"
        ? `This idea is wrong if price closes below the stop loss at ${px(stopLoss)}.`
        : `This idea is wrong if price closes above the stop loss at ${px(stopLoss)}.`,
    strength: entryStrength(reasons, side, bias),
    entry,
    stopLoss,
    takeProfit,
    riskReward: 2,
    active: true,
  };
}

function pickStrongestEntry(entries: DetectedItem[]): DetectedItem | null {
  if (entries.length === 0) return null;
  return [...entries].sort((a, b) => (b.strength ?? 0) - (a.strength ?? 0) || b.time - a.time)[0];
}

function detectEntries(
  candles: Candle[],
  fvgs: DetectedItem[],
  structure: DetectedItem[],
  orderBlocks: DetectedItem[],
  liquidity: DetectedItem[],
  levels: DetectedItem[],
  candlePatterns: DetectedItem[],
  bias: Bias | "neutral",
): DetectedItem[] {
  if (candles.length < 10) return [];
  const last = candles[candles.length - 1];
  const recent = candles.slice(-12);
  const entries: DetectedItem[] = [];

  const recentBullStruct = structure.find(
    (item) => (item.kind === "choch" || item.kind === "bos") && item.bias === "bullish" && item.active,
  );
  const recentBearStruct = structure.find(
    (item) => (item.kind === "choch" || item.kind === "bos") && item.bias === "bearish" && item.active,
  );

  const bullZones = [...fvgs, ...orderBlocks, ...levels].filter(
    (item) => item.active !== false && (item.bias === "bullish" || item.title === "Support" || item.title === "Support / Resistance"),
  );
  const bearZones = [...fvgs, ...orderBlocks, ...levels].filter(
    (item) => item.active !== false && (item.bias === "bearish" || item.title === "Resistance" || item.title === "Support / Resistance"),
  );

  for (const zone of bullZones) {
    const low = zone.priceLow ?? zone.price;
    const high = zone.priceHigh ?? zone.price;
    const tapped = recent.some((candle) => zoneTouched(candle, low, high));
    if (!tapped) continue;
    if (!(recentBullStruct || bias === "bullish")) continue;
    const confirming = candlePatterns.find(
      (item) => item.bias === "bullish" && item.time >= recent[0].time,
    );
    const sweep = liquidity.find((item) => item.title === "Sell-side Sweep" && item.time >= recent[0].time);
    if (!confirming && !sweep && !recentBullStruct) continue;
    const stop = Math.min(low, ...recent.map((c) => c.low)) * 0.999;
    const reasons = [
      recentBullStruct
        ? recentBullStruct.kind === "choch"
          ? "Price broke above the last swing high, so the recent downtrend may be turning up."
          : "Price broke above the last swing high, so the uptrend is still in place."
        : "The recent swing structure is already pointing up.",
      `Price came back to ${plainZoneName(zone.title)} near ${px(zone.price)}.`,
    ];
    if (sweep) reasons.push("Price first dipped below a recent low and then closed back above it.");
    if (confirming) reasons.push(`${confirming.title} confirmed the bounce.`);
    const entry = buildEntry(
      "bullish",
      last,
      last.close,
      stop,
      reasons,
      "A possible buy is a practice setup: the chart is leaning up, and price is reacting from a demand area, a sweep, or a confirming candle.",
      bias,
    );
    if (entry) entries.push(entry);
    break;
  }

  for (const zone of bearZones) {
    const low = zone.priceLow ?? zone.price;
    const high = zone.priceHigh ?? zone.price;
    const tapped = recent.some((candle) => zoneTouched(candle, low, high));
    if (!tapped) continue;
    if (!(recentBearStruct || bias === "bearish")) continue;
    const confirming = candlePatterns.find(
      (item) => item.bias === "bearish" && item.time >= recent[0].time,
    );
    const sweep = liquidity.find((item) => item.title === "Buy-side Sweep" && item.time >= recent[0].time);
    if (!confirming && !sweep && !recentBearStruct) continue;
    const stop = Math.max(high, ...recent.map((c) => c.high)) * 1.001;
    const reasons = [
      recentBearStruct
        ? recentBearStruct.kind === "choch"
          ? "Price broke below the last swing low, so the recent uptrend may be turning down."
          : "Price broke below the last swing low, so the downtrend is still in place."
        : "The recent swing structure is already pointing down.",
      `Price came back to ${plainZoneName(zone.title)} near ${px(zone.price)}.`,
    ];
    if (sweep) reasons.push("Price first poked above a recent high and then closed back below it.");
    if (confirming) reasons.push(`${confirming.title} confirmed the drop.`);
    const entry = buildEntry(
      "bearish",
      last,
      last.close,
      stop,
      reasons,
      "A possible sell is a practice setup: the chart is leaning down, and price is reacting from a supply area, a sweep, or a confirming candle.",
      bias,
    );
    if (entry) entries.push(entry);
    break;
  }

  const sellSweep = [...liquidity].reverse().find((item) => item.title === "Sell-side Sweep" && item.active);
  const buySweep = [...liquidity].reverse().find((item) => item.title === "Buy-side Sweep" && item.active);
  const bullConfirm = candlePatterns.find((item) => item.bias === "bullish" && item.time >= (sellSweep?.time ?? 0));
  const bearConfirm = candlePatterns.find((item) => item.bias === "bearish" && item.time >= (buySweep?.time ?? 0));

  if (sellSweep && bullConfirm && !entries.some((item) => item.bias === "bullish")) {
    const stop = (sellSweep.priceLow ?? sellSweep.price) * 0.999;
    const entry = buildEntry(
      "bullish",
      last,
      last.close,
      stop,
      [
        `Price dipped below a recent low near ${px(sellSweep.price)} and then closed back above it.`,
        `${bullConfirm.title} then confirmed the bounce.`,
      ],
      "A possible buy can also appear after price sweeps lows and a bullish candle closes back inside the range.",
      bias,
    );
    if (entry) entries.push(entry);
  }

  if (buySweep && bearConfirm && !entries.some((item) => item.bias === "bearish")) {
    const stop = (buySweep.priceHigh ?? buySweep.price) * 1.001;
    const entry = buildEntry(
      "bearish",
      last,
      last.close,
      stop,
      [
        `Price poked above a recent high near ${px(buySweep.price)} and then closed back below it.`,
        `${bearConfirm.title} then confirmed the drop.`,
      ],
      "A possible sell can also appear after price sweeps highs and a bearish candle closes back inside the range.",
      bias,
    );
    if (entry) entries.push(entry);
  }

  return entries.slice(-3);
}

function plainZoneName(title: string): string {
  if (title === "Bullish FVG") return "a bullish price gap";
  if (title === "Bearish FVG") return "a bearish price gap";
  if (title === "Bullish OB") return "a bullish order block";
  if (title === "Bearish OB") return "a bearish order block";
  if (title === "Support") return "support";
  if (title === "Resistance") return "resistance";
  if (title === "Support / Resistance") return "a support and resistance level";
  return title;
}

export function analyzeMarket(candles: Candle[]): AnalysisResult {
  if (candles.length < 20) {
    return { items: [], swings: [], latestEntry: null, activeEntries: [] };
  }
  const swings = findSwings(candles);
  const fvgs = detectFvgs(candles);
  const structure = detectStructure(candles, swings);
  const orderBlocks = detectOrderBlocks(candles, structure.events);
  const liquidity = detectLiquidity(candles, swings);
  const levels = detectSupportResistance(swings, candles);
  const candlePatterns = detectCandles(candles);
  const entries = detectEntries(
    candles,
    fvgs,
    structure.items,
    orderBlocks,
    liquidity,
    levels,
    candlePatterns,
    structure.bias,
  );

  const items = [
    ...entries,
    ...fvgs,
    ...structure.items,
    ...orderBlocks,
    ...liquidity,
    ...levels,
    ...candlePatterns,
  ];

  return {
    items,
    swings,
    latestEntry: pickStrongestEntry(entries),
    activeEntries: entries,
  };
}

export function itemDistance(item: DetectedItem, price: number): number {
  return pct(item.price, price);
}
