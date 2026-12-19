import type {
  IChartApi,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts";
import type { CanvasRenderingTarget2D } from "fancy-canvas";
import type { OverlayBox, OverlayLine, OverlayMark, OverlayModel } from "../types";

type HitRect = { id: string; x: number; y: number; w: number; h: number };

class OverlayRenderer implements IPrimitivePaneRenderer {
  constructor(private readonly primitive: PatternOverlayPrimitive) {}

  draw(target: CanvasRenderingTarget2D): void {
    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      this.primitive.paint(context, mediaSize.width, mediaSize.height);
    });
  }
}

class OverlayPaneView implements IPrimitivePaneView {
  private readonly _renderer: OverlayRenderer;

  constructor(primitive: PatternOverlayPrimitive) {
    this._renderer = new OverlayRenderer(primitive);
  }

  zOrder() {
    return "top" as const;
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

function overlaps(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w + 2 && a.x + a.w + 2 > b.x && a.y < b.y + b.h + 2 && a.y + a.h + 2 > b.y;
}

export class PatternOverlayPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private series: ISeriesApi<"Candlestick"> | null = null;
  private requestUpdate: (() => void) | null = null;
  private model: OverlayModel = { boxes: [], lines: [], marks: [] };
  private readonly paneView = new OverlayPaneView(this);
  private hits: HitRect[] = [];

  attached(param: SeriesAttachedParameter<Time, "Candlestick">): void {
    this.chart = param.chart;
    this.series = param.series as ISeriesApi<"Candlestick">;
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.series = null;
    this.requestUpdate = null;
  }

  setModel(model: OverlayModel): void {
    this.model = model;
    this.requestUpdate?.();
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.paneView];
  }

  updateAllViews(): void {
    // coordinates are resolved at paint time
  }

  hitTest(x: number, y: number) {
    for (let i = this.hits.length - 1; i >= 0; i -= 1) {
      const hit = this.hits[i];
      if (x >= hit.x && x <= hit.x + hit.w && y >= hit.y && y <= hit.y + hit.h) {
        return { externalId: hit.id, zOrder: "top" as const, cursorStyle: "pointer" };
      }
    }
    return null;
  }

  paint(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    this.hits = [];
    if (!this.chart || !this.series) return;
    const timeScale = this.chart.timeScale();
    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];

    const xOf = (time: number): number | null => {
      const coord = timeScale.timeToCoordinate(time as Time);
      return coord === null ? null : coord;
    };
    const yOf = (price: number): number | null => {
      const coord = this.series?.priceToCoordinate(price);
      return coord === null || coord === undefined ? null : coord;
    };

    const drawLabel = (
      id: string,
      text: string,
      x: number,
      y: number,
      color: string,
      selected: boolean,
    ) => {
      ctx.font = selected ? "600 11px ui-sans-serif, system-ui, sans-serif" : "500 10px ui-sans-serif, system-ui, sans-serif";
      const padX = 5;
      const w = ctx.measureText(text).width + padX * 2;
      const h = 16;
      const left = Math.min(Math.max(4, x), Math.max(4, width - w - 92));
      let top = y;
      let guard = 0;
      while (placed.some((box) => overlaps(box, { x: left, y: top, w, h })) && guard < 10) {
        top += guard % 2 === 0 ? 16 : -16;
        guard += 1;
      }
      if (top < 4) top = 4;
      if (top + h > height - 4) top = Math.max(4, height - h - 4);
      if (!selected && placed.some((box) => overlaps(box, { x: left, y: top, w, h }))) {
        return;
      }
      ctx.fillStyle = selected ? "rgba(15, 23, 32, 0.94)" : "rgba(8, 12, 18, 0.82)";
      ctx.strokeStyle = selected ? color : "rgba(255,255,255,0.08)";
      ctx.lineWidth = selected ? 1.5 : 1;
      roundRect(ctx, left, top, w, h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillText(text, left + padX, top + 11.5);
      placed.push({ x: left, y: top, w, h });
      this.hits.push({ id, x: left, y: top, w, h });
    };

    for (const box of this.model.boxes) {
      this.drawBox(ctx, box, xOf, yOf, drawLabel, width);
    }
    for (const line of this.model.lines) {
      this.drawLine(ctx, line, xOf, yOf, drawLabel, width);
    }
    for (const mark of this.model.marks) {
      this.drawMark(mark, xOf, yOf, drawLabel, width);
    }
  }

  private drawBox(
    ctx: CanvasRenderingContext2D,
    box: OverlayBox,
    xOf: (time: number) => number | null,
    yOf: (price: number) => number | null,
    drawLabel: (id: string, text: string, x: number, y: number, color: string, selected: boolean) => void,
    width: number,
  ): void {
    const x1 = xOf(box.t1);
    const x2 = xOf(box.t2) ?? width - 8;
    const y1 = yOf(Math.max(box.p1, box.p2));
    const y2 = yOf(Math.min(box.p1, box.p2));
    if (x1 === null || y1 === null || y2 === null) return;
    const left = Math.min(x1, x2);
    const right = Math.max(x1, x2);
    const top = Math.min(y1, y2);
    const height = Math.max(2, Math.abs(y2 - y1));
    ctx.fillStyle = box.fill;
    ctx.strokeStyle = box.stroke;
    ctx.lineWidth = box.selected ? 2 : 1;
    ctx.fillRect(left, top, Math.max(4, right - left), height);
    ctx.strokeRect(left, top, Math.max(4, right - left), height);
    this.hits.push({ id: box.id, x: left, y: top, w: Math.max(4, right - left), h: height });
    const labelX = left > width - 160 ? Math.max(4, left - 8) : left + 4;
    drawLabel(box.id, box.label, labelX, top - 18, box.stroke, Boolean(box.selected));
  }

  private drawLine(
    ctx: CanvasRenderingContext2D,
    line: OverlayLine,
    xOf: (time: number) => number | null,
    yOf: (price: number) => number | null,
    drawLabel: (id: string, text: string, x: number, y: number, color: string, selected: boolean) => void,
    width: number,
  ): void {
    const y = yOf(line.price);
    if (y === null) return;
    const x1 = xOf(line.t1) ?? 0;
    const x2 = xOf(line.t2) ?? width;
    ctx.strokeStyle = line.color;
    ctx.lineWidth = line.selected ? 2 : 1;
    ctx.setLineDash(line.dashed ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(Math.min(x1, x2), y);
    ctx.lineTo(Math.max(x1, x2), y);
    ctx.stroke();
    ctx.setLineDash([]);
    this.hits.push({
      id: line.id,
      x: Math.min(x1, x2),
      y: y - 6,
      w: Math.max(8, Math.abs(x2 - x1)),
      h: 12,
    });
    const labelX = line.label.startsWith("Support") || line.label === "Resistance" ? 8 : Math.min(x1, x2) + 6;
    drawLabel(line.id, line.label, labelX, y - 18, line.color, Boolean(line.selected));
  }

  private drawMark(
    mark: OverlayMark,
    xOf: (time: number) => number | null,
    yOf: (price: number) => number | null,
    drawLabel: (id: string, text: string, x: number, y: number, color: string, selected: boolean) => void,
    width: number,
  ): void {
    const x = xOf(mark.time);
    const y = yOf(mark.price);
    if (x === null || y === null) return;
    const labelY = mark.side === "above" ? y - 22 : y + 8;
    const labelX = x > width - 140 ? x - 120 : x - 10;
    drawLabel(mark.id, mark.text, labelX, labelY, mark.color, Boolean(mark.selected));
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
