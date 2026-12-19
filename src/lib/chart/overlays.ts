import type { DetectedItem, LayerId, OverlayModel } from "../types";

const COLORS = {
  bull: "#3dd68c",
  bear: "#f07178",
  gold: "#e6c07b",
  blue: "#6cb6ff",
  violet: "#c3a6ff",
  mute: "#8b9bb0",
};

export function buildOverlayModel(
  items: DetectedItem[],
  layers: Record<LayerId, boolean>,
  selectedId: string | null,
  lastTime: number,
  latestEntryId: string | null = null,
): OverlayModel {
  const model: OverlayModel = { boxes: [], lines: [], marks: [] };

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
        fill: bull ? "rgba(61, 214, 140, 0.14)" : "rgba(240, 113, 120, 0.14)",
        stroke: selected ? "#f4f7fb" : bull ? COLORS.bull : COLORS.bear,
        label: item.title,
        selected,
      });
    } else if (item.kind === "bos" || item.kind === "choch" || item.kind === "sr") {
      model.lines.push({
        id: item.id,
        t1: item.time,
        t2: item.endTime ?? lastTime,
        price: item.price,
        color: item.kind === "choch" ? COLORS.gold : item.kind === "sr" ? COLORS.blue : item.bias === "bullish" ? COLORS.bull : COLORS.bear,
        label: item.title,
        dashed: item.kind === "sr" || item.kind === "choch",
        selected,
      });
    } else if (item.kind === "swing") {
      model.marks.push({
        id: item.id,
        time: item.time,
        price: item.price,
        text: item.title === "Swing High" ? "SH" : "SL",
        color: COLORS.mute,
        side: item.title === "Swing High" ? "above" : "below",
        selected,
      });
    } else if (item.kind === "liquidity") {
      model.marks.push({
        id: item.id,
        time: item.time,
        price: item.price,
        text: item.title,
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
    } else if (item.kind === "entry") {
      if (item.id !== selectedId && item.id !== latestEntryId) continue;
      model.marks.push({
        id: item.id,
        time: item.time,
        price: item.price,
        text: item.title,
        color: item.bias === "bullish" ? COLORS.bull : COLORS.bear,
        side: item.bias === "bullish" ? "below" : "above",
        selected,
      });
    }
  }

  return model;
}
