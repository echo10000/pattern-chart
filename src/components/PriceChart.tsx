import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  TrackingModeExitMode,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { PatternOverlayPrimitive } from "@/lib/chart/overlayPrimitive";
import type { Candle, DetectedItem, OverlayModel } from "@/lib/types";

export type CrosshairBar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

type Props = {
  candles: Candle[];
  overlay: OverlayModel;
  selected: DetectedItem | null;
  latestEntry: DetectedItem | null;
  showEntries: boolean;
  fitKey: string;
  priceDigits: number;
  onSelect: (id: string | null) => void;
  onCrosshair: (bar: CrosshairBar | null) => void;
};

export function PriceChart({
  candles,
  overlay,
  selected,
  latestEntry,
  showEntries,
  fitKey,
  priceDigits,
  onSelect,
  onCrosshair,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const primitiveRef = useRef<PatternOverlayPrimitive | null>(null);
  const linesRef = useRef<IPriceLine[]>([]);
  const fittedRef = useRef(false);
  const candlesRef = useRef(candles);
  candlesRef.current = candles;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const chart = createChart(host, {
      layout: {
        background: { type: ColorType.Solid, color: "#131722" },
        textColor: "#787b86",
        fontSize: 12,
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        attributionLogo: true,
      },
      grid: {
        vertLines: { color: "#1e222d" },
        horzLines: { color: "#1e222d" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "#758696", width: 1, style: LineStyle.Dashed, labelBackgroundColor: "#363a45" },
        horzLine: { color: "#758696", width: 1, style: LineStyle.Dashed, labelBackgroundColor: "#363a45" },
      },
      rightPriceScale: {
        borderColor: "#2a2e39",
        minimumWidth: 64,
        scaleMargins: { top: 0.08, bottom: 0.08 },
      },
      timeScale: {
        borderColor: "#2a2e39",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 8,
        barSpacing: 7,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
        axisDoubleClickReset: true,
      },
      kineticScroll: { touch: true, mouse: false },
      trackingMode: { exitMode: TrackingModeExitMode.OnNextTap },
      autoSize: true,
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#089981",
      downColor: "#f23645",
      borderVisible: false,
      wickUpColor: "#089981",
      wickDownColor: "#f23645",
      priceLineVisible: true,
      lastValueVisible: true,
      priceLineWidth: 1,
      priceLineStyle: LineStyle.Dashed,
    });
    const primitive = new PatternOverlayPrimitive();
    series.attachPrimitive(primitive);

    chart.subscribeClick((param) => {
      const id = param.hoveredObjectId;
      if (typeof id === "string") onSelect(id);
    });
    chart.subscribeCrosshairMove((param) => {
      const point = param.seriesData.get(series);
      if (!point || !("open" in point) || typeof param.time !== "number") {
        onCrosshair(null);
        return;
      }
      onCrosshair({
        time: param.time,
        open: point.open,
        high: point.high,
        low: point.low,
        close: point.close,
      });
    });

    const resetView = () => {
      const count = candlesRef.current.length;
      if (count === 0) return;
      showLatestBars(chart, count, host.clientWidth);
      series.priceScale().applyOptions({ autoScale: true });
    };

    let lastTap = 0;
    let startX = 0;
    let startY = 0;
    let moved = false;
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      moved = false;
    };
    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      if (Math.hypot(touch.clientX - startX, touch.clientY - startY) > 8) moved = true;
    };
    const onTouchEnd = () => {
      if (moved) return;
      const now = Date.now();
      if (now - lastTap < 320) resetView();
      lastTap = now;
    };
    host.addEventListener("dblclick", resetView);
    host.addEventListener("touchstart", onTouchStart, { passive: true });
    host.addEventListener("touchmove", onTouchMove, { passive: true });
    host.addEventListener("touchend", onTouchEnd);

    chartRef.current = chart;
    seriesRef.current = series;
    primitiveRef.current = primitive;
    fittedRef.current = false;

    return () => {
      host.removeEventListener("dblclick", resetView);
      host.removeEventListener("touchstart", onTouchStart);
      host.removeEventListener("touchmove", onTouchMove);
      host.removeEventListener("touchend", onTouchEnd);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      primitiveRef.current = null;
      linesRef.current = [];
    };
  }, [onSelect, onCrosshair]);

  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart || candles.length === 0) return;
    series.setData(
      candles.map((candle) => ({
        time: candle.time as UTCTimestamp,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      })),
    );
    const last = candles[candles.length - 1];
    const rising = last.close >= last.open;
    series.applyOptions({
      priceLineColor: rising ? "#089981" : "#f23645",
    });
    if (!fittedRef.current) {
      showLatestBars(chart, candles.length, hostRef.current?.clientWidth ?? 800);
      series.priceScale().applyOptions({ autoScale: true });
      fittedRef.current = true;
    }
  }, [candles]);

  useEffect(() => {
    fittedRef.current = false;
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series || candles.length === 0) return;
    showLatestBars(chart, candles.length, hostRef.current?.clientWidth ?? 800);
    series.priceScale().applyOptions({ autoScale: true });
    fittedRef.current = true;
  }, [fitKey, candles.length]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    const precision = Math.max(0, Math.min(8, priceDigits));
    series.applyOptions({
      priceFormat: {
        type: "price",
        precision,
        minMove: Number((10 ** -precision).toFixed(precision)),
      },
    });
  }, [priceDigits]);

  useEffect(() => {
    primitiveRef.current?.setModel(overlay);
  }, [overlay]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    for (const line of linesRef.current) series.removePriceLine(line);
    linesRef.current = [];
    const setup = selected?.kind === "entry" ? selected : showEntries ? latestEntry : null;
    series.applyOptions({ lastValueVisible: true, priceLineVisible: true });
    if (!setup || setup.entry === undefined || setup.stopLoss === undefined || setup.takeProfit === undefined) {
      return;
    }
    linesRef.current = [
      series.createPriceLine({
        price: setup.entry,
        color: "#d1d4dc",
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: "",
      }),
      series.createPriceLine({
        price: setup.stopLoss,
        color: "#f23645",
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: "",
      }),
      series.createPriceLine({
        price: setup.takeProfit,
        color: "#089981",
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: "",
      }),
    ];
  }, [selected, latestEntry, showEntries]);

  return <div ref={hostRef} className="chart-host" />;
}

function showLatestBars(chart: IChartApi, count: number, width: number): void {
  const narrow = width < 720;
  const visible = Math.min(count, narrow ? 48 : 110);
  const rightOffset = narrow ? 6 : 10;
  chart.timeScale().applyOptions({ rightOffset, barSpacing: narrow ? 7 : 8 });
  chart.timeScale().setVisibleLogicalRange({
    from: Math.max(0, count - visible),
    to: count + rightOffset,
  });
}
