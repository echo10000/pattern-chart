import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { PatternOverlayPrimitive } from "@/lib/chart/overlayPrimitive";
import type { Candle, DetectedItem, OverlayModel } from "@/lib/types";

type Props = {
  candles: Candle[];
  overlay: OverlayModel;
  selected: DetectedItem | null;
  latestEntry: DetectedItem | null;
  showEntries: boolean;
  fitKey: string;
  onSelect: (id: string | null) => void;
};

export function PriceChart({
  candles,
  overlay,
  selected,
  latestEntry,
  showEntries,
  fitKey,
  onSelect,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const primitiveRef = useRef<PatternOverlayPrimitive | null>(null);
  const linesRef = useRef<IPriceLine[]>([]);
  const fittedRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const chart = createChart(host, {
      layout: {
        background: { type: ColorType.Solid, color: "#0b1016" },
        textColor: "#9aabbd",
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: {
        borderColor: "rgba(255,255,255,0.08)",
        timeVisible: true,
        secondsVisible: false,
      },
      autoSize: true,
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#3dd68c",
      downColor: "#f07178",
      borderVisible: false,
      wickUpColor: "#3dd68c",
      wickDownColor: "#f07178",
    });
    const primitive = new PatternOverlayPrimitive();
    series.attachPrimitive(primitive);

    chart.subscribeClick((param) => {
      const id = param.hoveredObjectId;
      if (typeof id === "string") onSelect(id);
    });

    chartRef.current = chart;
    seriesRef.current = series;
    primitiveRef.current = primitive;
    fittedRef.current = false;

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      primitiveRef.current = null;
      linesRef.current = [];
    };
  }, [onSelect]);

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
    if (!fittedRef.current) {
      chart.timeScale().fitContent();
      series.priceScale().applyOptions({ autoScale: true });
      fittedRef.current = true;
    }
  }, [candles]);

  useEffect(() => {
    fittedRef.current = false;
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series || candles.length === 0) return;
    chart.timeScale().fitContent();
    series.priceScale().applyOptions({ autoScale: true });
    fittedRef.current = true;
  }, [fitKey, candles.length]);

  useEffect(() => {
    primitiveRef.current?.setModel(overlay);
  }, [overlay]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    for (const line of linesRef.current) series.removePriceLine(line);
    linesRef.current = [];
    const setup = selected?.kind === "entry" ? selected : showEntries ? latestEntry : null;
    if (!setup || setup.entry === undefined || setup.stopLoss === undefined || setup.takeProfit === undefined) {
      return;
    }
    linesRef.current = [
      series.createPriceLine({
        price: setup.entry,
        color: "#6cb6ff",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Entry",
      }),
      series.createPriceLine({
        price: setup.stopLoss,
        color: "#f07178",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "SL",
      }),
      series.createPriceLine({
        price: setup.takeProfit,
        color: "#3dd68c",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "TP 1:2",
      }),
    ];
  }, [selected, latestEntry, showEntries]);

  return <div ref={hostRef} className="chart-host" />;
}
