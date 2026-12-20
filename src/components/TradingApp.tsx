import { useCallback, useEffect, useMemo, useState } from "react";
import { PriceChart } from "@/components/PriceChart";
import { displayTitle } from "@/lib/chart/labels";
import { buildOverlayModel } from "@/lib/chart/overlays";
import { analyzeMarket } from "@/lib/detect/analyze";
import { DEFAULT_SYMBOLS, TIMEFRAMES, formatPrice, normalizeSymbol } from "@/lib/market/constants";
import { loadHistory, startLiveFeed } from "@/lib/market/live";
import type { Candle, ConnectionState, DetectedItem, LayerId, Timeframe } from "@/lib/types";

const LAYER_LABELS: Array<{ id: LayerId; label: string }> = [
  { id: "fvg", label: "FVG" },
  { id: "structure", label: "Structure" },
  { id: "orderBlocks", label: "Order Blocks" },
  { id: "liquidity", label: "Liquidity" },
  { id: "sr", label: "S&R" },
  { id: "candles", label: "Candles" },
  { id: "entries", label: "Entries" },
];

const DEFAULT_LAYERS: Record<LayerId, boolean> = {
  fvg: true,
  structure: true,
  orderBlocks: true,
  liquidity: true,
  sr: true,
  candles: true,
  entries: true,
};

function statusColor(status: ConnectionState["status"]): string {
  if (status === "live") return "#3dd68c";
  if (status === "polling") return "#e6c07b";
  if (status === "error") return "#f07178";
  return "#6cb6ff";
}

export default function TradingApp() {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [customSymbol, setCustomSymbol] = useState("");
  const [timeframe, setTimeframe] = useState<Timeframe>("5m");
  const [layers, setLayers] = useState(DEFAULT_LAYERS);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [historySource, setHistorySource] = useState("—");
  const [connection, setConnection] = useState<ConnectionState>({
    status: "connecting",
    source: "Public feeds",
    detail: "Loading market data",
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedOpen, setFeedOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const onSelect = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) setFeedOpen(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let stopLive: (() => void) | null = null;
    setLoading(true);
    setError(null);
    setSelectedId(null);
    setCandles([]);
    setConnection({
      status: "connecting",
      source: "Public feeds",
      detail: `Loading ${symbol} ${timeframe}`,
    });

    void (async () => {
      try {
        const history = await loadHistory(symbol, timeframe, 500);
        if (cancelled) return;
        setCandles(history.candles);
        setHistorySource(history.source);
        setLoading(false);
        stopLive = startLiveFeed(symbol, timeframe, history.candles, {
          onCandles: (next) => {
            if (!cancelled) setCandles(next);
          },
          onStatus: (state) => {
            if (!cancelled) setConnection(state);
          },
        });
      } catch (err) {
        if (cancelled) return;
        setLoading(false);
        setError(err instanceof Error ? err.message : "Failed to load candles");
        setConnection({
          status: "error",
          source: "Public feeds",
          detail: "Historical candles failed to load",
        });
      }
    })();

    return () => {
      cancelled = true;
      stopLive?.();
    };
  }, [symbol, timeframe]);

  const analysis = useMemo(() => analyzeMarket(candles), [candles]);
  const last = candles[candles.length - 1];
  const selected = analysis.items.find((item) => item.id === selectedId) ?? null;
  const shownEntry = selected?.kind === "entry" ? selected : layers.entries ? analysis.latestEntry : null;
  const overlay = useMemo(
    () => buildOverlayModel(analysis.items, layers, selectedId, last?.time ?? 0, shownEntry, symbol),
    [analysis.items, layers, selectedId, last?.time, shownEntry, symbol],
  );

  const feedItems = useMemo(() => {
    const visible = analysis.items.filter((item) => layers[item.layer] || item.id === selectedId);
    const entries = visible.filter((item) => item.kind === "entry");
    const rest = visible.filter((item) => item.kind !== "entry" && item.kind !== "swing");
    return [...entries, ...rest.slice().reverse()].slice(0, 40);
  }, [analysis.items, layers, selectedId]);

  const applyCustomSymbol = () => {
    const next = normalizeSymbol(customSymbol);
    if (next) setSymbol(next);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">LPC</span>
          <div>
            <strong>Live Pattern Chart</strong>
            <p>Rule-based structure and confluence labels</p>
          </div>
        </div>

        <div className="toolbar-group">
          {DEFAULT_SYMBOLS.map((item) => (
            <button
              key={item}
              className={item === symbol ? "chip active" : "chip"}
              onClick={() => setSymbol(item)}
            >
              {item.replace("USDT", "")}
            </button>
          ))}
          <form
            className="symbol-form"
            onSubmit={(event) => {
              event.preventDefault();
              applyCustomSymbol();
            }}
          >
            <input
              value={customSymbol}
              onChange={(event) => setCustomSymbol(event.target.value)}
              placeholder="Symbol"
              aria-label="Custom symbol"
            />
            <button type="submit" className="chip">
              Go
            </button>
          </form>
        </div>

        <div className="toolbar-group">
          {TIMEFRAMES.map((item) => (
            <button
              key={item}
              className={item === timeframe ? "chip active" : "chip"}
              onClick={() => setTimeframe(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="status-pill" title={connection.detail}>
          <span className="status-dot" style={{ background: statusColor(connection.status) }} />
          <span>
            {connection.status === "live" ? "Live" : connection.status === "polling" ? "Polling" : connection.status}
            {" · "}
            {connection.source}
          </span>
        </div>

        <button className="chip feed-toggle" onClick={() => setFeedOpen((open) => !open)}>
          {feedOpen ? "Hide feed" : "Live feed"}
        </button>
      </header>

      <div className="layerbar">
        {LAYER_LABELS.map((layer) => (
          <button
            key={layer.id}
            className={layers[layer.id] ? "pill on" : "pill"}
            onClick={() => setLayers((current) => ({ ...current, [layer.id]: !current[layer.id] }))}
          >
            {layer.label}
          </button>
        ))}
        <div className="quote">
          <span>{symbol}</span>
          <strong>{last ? formatPrice(last.close, symbol) : "—"}</strong>
          <em>
            Hist {historySource} · {candles.length} bars
          </em>
        </div>
      </div>

      <main className={feedOpen ? "workspace feed-open" : "workspace"}>
        <section className="chart-pane">
          {loading && <div className="chart-overlay">Loading live candles…</div>}
          {error && <div className="chart-overlay error">{error}</div>}
          <PriceChart
            candles={candles}
            overlay={overlay}
            selected={selected}
            latestEntry={analysis.latestEntry}
            showEntries={layers.entries}
            fitKey={`${symbol}-${timeframe}`}
            onSelect={onSelect}
          />
          <div className="chart-legend">
            Price gap = unfilled jump between candles · Order block = last opposite candle before a strong move ·
            Break of structure = trend continuation · Trend change = first break against the old trend
          </div>
        </section>

        <aside className="feed-pane">
          <div className="feed-head">
            <h2>Live Setups & Pattern Feed</h2>
            <p>Click a row to highlight it on the chart.</p>
          </div>
          {analysis.activeEntries.length > 0 && (
            <div className="setup-stack">
              {analysis.activeEntries.length > 1 && analysis.latestEntry && (
                <p className="setup-note">
                  Two ideas are active. They are separate. The chart is showing the stronger one:{" "}
                  {displayTitle(analysis.latestEntry)}.
                </p>
              )}
              {analysis.activeEntries.map((item) => (
                <SetupCard
                  key={item.id}
                  item={item}
                  symbol={symbol}
                  shown={shownEntry?.id === item.id}
                  selected={item.id === selectedId}
                  onSelect={onSelect}
                />
              ))}
            </div>
          )}
          {selected && selected.kind !== "entry" && <ExplanationCard item={selected} symbol={symbol} />}
          <div className="feed-list">
            {feedItems.length === 0 && <p className="empty">Waiting for enough candles to label patterns.</p>}
            {feedItems
              .filter((item) => item.kind !== "entry")
              .map((item) => (
                <button
                  key={item.id}
                  className={item.id === selectedId ? "feed-item active" : "feed-item"}
                  onClick={() => onSelect(item.id)}
                >
                  <span className={`tag ${item.bias}`}>{displayTitle(item)}</span>
                  <span className="feed-price">{formatPrice(item.price, symbol)}</span>
                  <span className="feed-time">{new Date(item.time * 1000).toLocaleTimeString()}</span>
                </button>
              ))}
          </div>
        </aside>
      </main>

      <footer className="disclaimer">
        Pattern labels and Possible Entry zones are rule-based tools for learning and chart review. They are not
        financial advice, trade signals, or a promise of profit.
      </footer>
    </div>
  );
}

function SetupCard({
  item,
  symbol,
  shown,
  selected,
  onSelect,
}: {
  item: DetectedItem;
  symbol: string;
  shown: boolean;
  selected: boolean;
  onSelect: (id: string | null) => void;
}) {
  const buy = item.bias === "bullish";
  return (
    <button
      type="button"
      className={selected || shown ? "setup-card active" : "setup-card"}
      onClick={() => onSelect(item.id)}
    >
      <div className="setup-card-head">
        <strong className={buy ? "tag bullish" : "tag bearish"}>{displayTitle(item)}</strong>
        <span>{shown ? "Shown on chart" : "Also active"}</span>
      </div>
      <p>
        <strong>Direction. </strong>
        {buy ? "This idea looks for price to rise from the entry." : "This idea looks for price to fall from the entry."}
      </p>
      <p>
        <strong>Why it appeared. </strong>
        {(item.reasons ?? [item.why]).join(" ")}
      </p>
      <p>
        <strong>What would cancel it. </strong>
        {item.invalidation ?? item.why}
      </p>
      {item.entry !== undefined && item.stopLoss !== undefined && item.takeProfit !== undefined && (
        <dl>
          <div>
            <dt>Entry</dt>
            <dd>{formatPrice(item.entry, symbol)}</dd>
          </div>
          <div>
            <dt>Stop loss (get out if wrong)</dt>
            <dd>{formatPrice(item.stopLoss, symbol)}</dd>
          </div>
          <div>
            <dt>Take profit (target)</dt>
            <dd>{formatPrice(item.takeProfit, symbol)}</dd>
          </div>
          <div>
            <dt>Risk / reward</dt>
            <dd>1:{item.riskReward ?? 2}</dd>
          </div>
        </dl>
      )}
    </button>
  );
}

function ExplanationCard({ item, symbol }: { item: DetectedItem; symbol: string }) {
  return (
    <article className="explain">
      <h3>{displayTitle(item)}</h3>
      <p>
        <strong>What this is. </strong>
        {item.what}
      </p>
      <p>
        <strong>Why it triggered. </strong>
        {item.why}
      </p>
      {item.kind === "entry" && item.entry !== undefined && item.stopLoss !== undefined && item.takeProfit !== undefined && (
        <dl>
          <div>
            <dt>Entry</dt>
            <dd>{formatPrice(item.entry, symbol)}</dd>
          </div>
          <div>
            <dt>Stop loss (get out if wrong)</dt>
            <dd>{formatPrice(item.stopLoss, symbol)}</dd>
          </div>
          <div>
            <dt>Take profit (target)</dt>
            <dd>{formatPrice(item.takeProfit, symbol)}</dd>
          </div>
          <div>
            <dt>Risk / reward</dt>
            <dd>1:{item.riskReward ?? 2}</dd>
          </div>
        </dl>
      )}
    </article>
  );
}
