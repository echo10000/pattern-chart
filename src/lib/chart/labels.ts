import type { DetectedItem } from "../types";

export function displayTitle(item: DetectedItem): string {
  if (item.kind === "entry") {
    return item.bias === "bullish" ? "Possible buy" : "Possible sell";
  }
  if (item.kind === "fvg") {
    return item.bias === "bullish" ? "Bullish price gap" : "Bearish price gap";
  }
  if (item.kind === "orderBlock") {
    return item.bias === "bullish" ? "Bullish order block" : "Bearish order block";
  }
  if (item.kind === "bos") {
    return item.bias === "bullish" ? "Break of structure up" : "Break of structure down";
  }
  if (item.kind === "choch") {
    return item.bias === "bullish" ? "Trend change up" : "Trend change down";
  }
  if (item.kind === "swing") {
    return item.title === "Swing High" ? "Swing high" : "Swing low";
  }
  if (item.title === "Sell-side Sweep") return "Sell-side sweep";
  if (item.title === "Buy-side Sweep") return "Buy-side sweep";
  return item.title;
}

export function chartLabel(item: DetectedItem): string {
  if (item.kind === "fvg") return item.bias === "bullish" ? "Bull gap" : "Bear gap";
  if (item.kind === "orderBlock") return item.bias === "bullish" ? "Bull OB" : "Bear OB";
  if (item.kind === "bos") return item.bias === "bullish" ? "BOS up" : "BOS down";
  if (item.kind === "choch") return item.bias === "bullish" ? "Shift up" : "Shift down";
  if (item.kind === "swing") return item.title === "Swing High" ? "Swing high" : "Swing low";
  if (item.title === "Sell-side Sweep") return "Sweep low";
  if (item.title === "Buy-side Sweep") return "Sweep high";
  if (item.title === "Bullish Engulfing") return "Engulf up";
  if (item.title === "Bearish Engulfing") return "Engulf down";
  if (item.title === "Hammer / Pin Bar") return "Hammer";
  if (item.title === "Shooting Star") return "Star";
  if (item.title === "Support / Resistance") return "S/R";
  return item.title;
}

export function plainPatternName(title: string): string {
  if (title.includes("FVG") || title.toLowerCase().includes("price gap")) {
    return title.toLowerCase().includes("bear") ? "a bearish price gap" : "a bullish price gap";
  }
  if (title.includes("OB") || title.toLowerCase().includes("order block")) {
    return title.toLowerCase().includes("bear") ? "a bearish order block" : "a bullish order block";
  }
  if (title === "Support") return "support";
  if (title === "Resistance") return "resistance";
  if (title === "Support / Resistance") return "a support and resistance level";
  if (title.startsWith("BOS") || title.startsWith("Break of structure")) {
    return title.includes("↓") || title.includes("down")
      ? "a break of structure down"
      : "a break of structure up";
  }
  if (title.startsWith("CHoCH") || title.startsWith("Trend change")) {
    return title.includes("↓") || title.includes("down") ? "a trend change down" : "a trend change up";
  }
  return title;
}
