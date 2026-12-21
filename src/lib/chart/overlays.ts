import { formatPrice } from "../market/constants";
import type { DetectedItem, LayerId, OverlayModel } from "../types";
import { chartLabel } from "./labels";

const COLORS = {
  bull: "#089981",
  bear: "#f23645",
  gold: "#f0b90b",
  blue: "#2962ff",
  violet: "#9c6bff",
  mute: "#787b86",
};

export function buildOverlayModel(
  items: DetectedItem[],
  layers: Record<LayerId, boolean>,
  selectedId: string | null,
  lastTime: number,
  shownEntry: DetectedItem | null = null,
  symbol = "BTCUSDT",
): OverlayModel {
  const model: OverlayModel = { boxes: [], lines: [], marks: [], positions: [] };

  for (const item of items) {
    if (!layers[item.layer] && item.id !== selectedId) continue;
    const selected = item.id === selectedId;
    if (item.kind === "fvg" || item.kind === "orderBlock") {
      const bull = item.bias === "bullish";
      model.boxes.push({
        id: item.id,
        t1: item.time,
        t2: item.endTime ?? lastTime,
        p1: item.priceHigh ?? item.price,
        p2: item.priceLow ?? item.price,
        fill: bull ? "rgba(8, 153, 129, 0.16)" : "rgba(242, 54, 69, 0.16)",
        stroke: selected ? "#f4f7fb" : bull ? COLORS.bull : COLORS.bear,
        label: chartLabel(item),
        selected,
      });
    } else if (item.kind === "bos" || item.kind === "choch" || item.kind === "sr") {
      model.lines.push({
        id: item.id,
        t1: item.time,
        t2: item.endTime ?? lastTime,
        price: item.price,
        color: item.kind === "choch" ? COLORS.gold : item.kind === "sr" ? COLORS.blue : item.bias === "bullish" ? COLORS.bull : COLORS.bear,
        label: chartLabel(item),
        dashed: item.kind === "sr" || item.kind === "choch",
        selected,
      });
    } else if (item.kind === "swing") {
      model.marks.push({
        id: item.id,
        time: item.time,
        price: item.price,
        text: chartLabel(item),
        color: COLORS.mute,
        side: item.title === "Swing High" ? "above" : "below",
        selected,
      });
    } else if (item.kind === "liquidity") {
      model.marks.push({
        id: item.id,
        time: item.time,
        price: item.price,
        text: chartLabel(item),
        color: item.bias === "bullish" ? COLORS.bull : COLORS.bear,
        side: item.bias === "bullish" ? "below" : "above",
        selected,
      });
    } else if (item.kind === "candle") {
      model.marks.push({
        id: item.id,
        time: item.time,
        price: item.price,
        text: item.title,
        color: item.bias === "bearish" ? COLORS.bear : item.bias === "bullish" ? COLORS.bull : COLORS.gold,
        side: item.bias === "bearish" ? "above" : "below",
        selected,
      });
    }
  }

  if (
    shownEntry &&
    shownEntry.kind === "entry" &&
    shownEntry.entry !== undefined &&
    shownEntry.stopLoss !== undefined &&
    shownEntry.takeProfit !== undefined &&
    (layers.entries || shownEntry.id === selectedId)
  ) {
    const buy = shownEntry.bias === "bullish";
    const grade = shownEntry.grade;
    model.positions.push({
      id: shownEntry.id,
      t1: lastTime || shownEntry.time,
      entry: shownEntry.entry,
      stop: shownEntry.stopLoss,
      target: shownEntry.takeProfit,
      bias: buy ? "bullish" : "bearish",
      title: buy ? "Possible buy" : "Possible sell",
      gradeLabel: grade ? `${buy ? "Buy" : "Sell"} · ${grade}/10` : buy ? "Buy" : "Sell",
      whyLabel: shownEntry.gradeWhy ?? "",
      entryLabel: `Entry ${formatPrice(shownEntry.entry, symbol)}`,
      stopLabel: `Stop ${formatPrice(shownEntry.stopLoss, symbol)}`,
      targetLabel: `Target ${formatPrice(shownEntry.takeProfit, symbol)}`,
      rrLabel: `1:${shownEntry.riskReward ?? 2}`,
      selected: shownEntry.id === selectedId,
    });
  }

  return model;
}
