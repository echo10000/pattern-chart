import { useCallback, useEffect, useMemo, useState } from "react";
import { PriceChart, type CrosshairBar } from "@/components/PriceChart";
import { displayTitle } from "@/lib/chart/labels";
import { buildOverlayModel } from "@/lib/chart/overlays";
import { analyzeMarket } from "@/lib/detect/analyze";
import { entryGradeLabel, gradeFromStrength, gradeWhy } from "@/lib/detect/grade";
import { TIMEFRAMES, formatPrice, normalizeSymbol } from "@/lib/market/constants";
import { loadHistory, startLiveFeed } from "@/lib/market/live";
import { MARKET_GROUPS, MARKETS, marketById, priceDigits } from "@/lib/market/markets";
import type { Candle, ConnectionState, DetectedItem, LayerId, Timeframe } from "@/lib/types";

const LAYER_LABELS: Array<{ id: LayerId; label: string; short: string }> = [
  { id: "fvg", label: "Fair value gaps", short: "FVG" },
  { id: "structure", label: "Structure", short: "STR" },
  { id: "orderBlocks", label: "Order blocks", short: "OB" },
  { id: "liquidity", label: "Liquidity", short: "LIQ" },
  { id: "sr", label: "Support / resistance", short: "S/R" },
  { id: "candles", label: "Candle patterns", short: "CND" },
  { id: "entries", label: "Entries", short: "ENT" },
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

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
};

function statusColor(status: ConnectionState["status"]): string {
  if (status === "live") return "#089981";
  if (status === "polling") return "#f0b90b";
  if (status === "error") return "#f23645";
  return "#2962ff";
}

function withGrade(item: DetectedItem): DetectedItem {
  if (item.kind !== "entry") return item;
  return {
    ...item,
    grade: gradeFromStrength(item.strength ?? 4),
    gradeWhy: gradeWhy(item),
  };
}

export default function TradingApp() {
  const [symbol, setSymbol] = useState("BTCUSDT");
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
  const [feedOpen, setFeedOpen] = useState(() => window.innerWidth > 900);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [indicatorsOpen, setIndicatorsOpen] = useState(false);
  const [timeframeOpen, setTimeframeOpen] = useState(false);
  const [crosshair, setCrosshair] = useState<CrosshairBar | null>(null);

  const onSelect = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) setFeedOpen(true);
  }, []);

  const onCrosshair = useCallback((bar: CrosshairBar | null) => {
    setCrosshair(bar);
  }, []);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let stopLive: (() => void) | null = null;
    setLoading(true);
    setError(null);
    setSelectedId(null);
    setCandles([]);
    setCrosshair(null);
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
  const gradedEntries = useMemo(() => analysis.activeEntries.map(withGrade), [analysis.activeEntries]);
  const latestEntry = analysis.latestEntry ? withGrade(analysis.latestEntry) : null;
  const last = candles[candles.length - 1];
  const selectedRaw = analysis.items.find((item) => item.id === selectedId) ?? null;
  const selected = selectedRaw ? withGrade(selectedRaw) : null;
  const shownEntry = selected?.kind === "entry" ? selected : layers.entries ? latestEntry : null;
  const overlay = useMemo(
    () => buildOverlayModel(analysis.items, layers, selectedId, last?.time ?? 0, shownEntry, symbol),
    [analysis.items, layers, selectedId, last?.time, shownEntry, symbol],
  );

  const feedItems = useMemo(() => {
    const visible = analysis.items.filter((item) => layers[item.layer] || item.id === selectedId);
    const entries = visible.filter((item) => item.kind === "entry").map(withGrade);
    const rest = visible.filter((item) => item.kind !== "entry" && item.kind !== "swing");
    return [...entries, ...rest.slice().reverse()].slice(0, 40);
  }, [analysis.items, layers, selectedId]);

  const market = marketById(symbol);
  const digits = priceDigits(last?.close ?? 1, symbol);
  const quote = crosshair ?? last;
  const change = last && candles.length > 1 ? last.close - candles[candles.length - 2].close : 0;
  const filteredMarkets = MARKETS.filter((item) => {
    const haystack = `${item.id} ${item.label} ${item.name} ${item.group}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  const chooseSymbol = (next: string) => {
    setSymbol(next);
    setSearchOpen(false);
    setQuery("");
  };

  const applyCustomSymbol = () => {
    const next = normalizeSymbol(query);
    if (next) chooseSymbol(next);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="symbol-btn" onClick={() => setSearchOpen(true)} aria-label="Search markets">
          <strong>{symbol}</strong>
          <span>{market?.id === "XAUUSD" ? "Spot gold" : (market?.name ?? "Custom")}</span>
        </button>

        <div className="tf-row">
          {TIMEFRAMES.map((item) => (
            <button
              key={item}
              className={item === timeframe ? "tf active" : "tf"}
              onClick={() => setTimeframe(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <button className="tf mobile-tf" onClick={() => setTimeframeOpen((open) => !open)}>
          {timeframe}
        </button>

        <button className="tool-btn" onClick={() => setIndicatorsOpen((open) => !open)}>
          Indicators
        </button>

        <div className="status-pill" title={`${connection.detail} · ${historySource} · ${candles.length} bars`}>
          <span className="status-dot" style={{ background: statusColor(connection.status) }} />
          <span className="status-text">
            {connection.status === "live" ? "Live" : connection.status === "polling" ? "Updating" : connection.status}
          </span>
        </div>

        {installEvent && (
          <button
            className="tool-btn"
            onClick={() => {
              void installEvent.prompt();
              setInstallEvent(null);
            }}
          >
            Install
          </button>
        )}

        <button className="tool-btn feed-toggle" onClick={() => setFeedOpen((open) => !open)}>
          {feedOpen ? "Hide" : "Feed"}
        </button>
      </header>

      {timeframeOpen && (
        <div className="menu-pop">
          {TIMEFRAMES.map((item) => (
            <button
              key={item}
              className={item === timeframe ? "tf active" : "tf"}
              onClick={() => {
                setTimeframe(item);
                setTimeframeOpen(false);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      )}

      {indicatorsOpen && (
        <div className="indicator-sheet">
          <div className="sheet-head">
            <strong>Indicators</strong>
            <button className="tool-btn" onClick={() => setIndicatorsOpen(false)}>
              Close
            </button>
          </div>
          {LAYER_LABELS.map((layer) => (
            <button
              key={layer.id}
              className={layers[layer.id] ? "indicator-row on" : "indicator-row"}
              onClick={() => setLayers((current) => ({ ...current, [layer.id]: !current[layer.id] }))}
            >
              <span>{layer.label}</span>
              <em>{layers[layer.id] ? "On" : "Off"}</em>
            </button>
          ))}
        </div>
      )}

      <main className={feedOpen ? "workspace feed-open" : "workspace"}>
        <aside className="tool-rail" aria-label="Pattern overlays">
          {LAYER_LABELS.map((layer) => (
            <button
              key={layer.id}
              className={layers[layer.id] ? "rail-btn on" : "rail-btn"}
              title={layer.label}
              onClick={() => setLayers((current) => ({ ...current, [layer.id]: !current[layer.id] }))}
            >
              {layer.short}
            </button>
          ))}
        </aside>

        <section className="chart-pane">
          <div className="ohlc-legend">
            <strong>{symbol}</strong>
            <span>{timeframe}</span>
            {quote && (
              <>
                <span>O {formatPrice(quote.open, symbol)}</span>
                <span>H {formatPrice(quote.high, symbol)}</span>
                <span>L {formatPrice(quote.low, symbol)}</span>
                <span className={quote.close >= quote.open ? "up" : "down"}>C {formatPrice(quote.close, symbol)}</span>
              </>
            )}
            {last && (
              <span className={change >= 0 ? "up change" : "down change"}>
                {change >= 0 ? "+" : ""}
                {formatPrice(change, symbol)}
              </span>
            )}
          </div>
          {loading && <div className="chart-overlay">Loading live candles…</div>}
          {error && <div className="chart-overlay error">{error}</div>}
          <PriceChart
            candles={candles}
            overlay={overlay}
            selected={selected}
            latestEntry={latestEntry}
            showEntries={layers.entries}
            fitKey={`${symbol}-${timeframe}`}
            priceDigits={digits}
            onSelect={onSelect}
            onCrosshair={onCrosshair}
          />
        </section>

        <aside className="feed-pane">
          <div className="feed-head">
            <h2>Setups</h2>
            <p>Grade = how many signals agree. It is not a chance of winning.</p>
          </div>
          {gradedEntries.length > 0 && (
            <div className="setup-stack">
              {gradedEntries.length > 1 && latestEntry && (
                <p className="setup-note">
                  Two ideas are active. The chart is showing the stronger one: {entryGradeLabel(latestEntry)}.
                </p>
              )}
              {gradedEntries.map((item) => (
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

      <footer className="bottom-bar">
        {shownEntry ? (
          <button className="setup-chip" onClick={() => setFeedOpen(true)}>
            <strong className={shownEntry.bias === "bullish" ? "tag bullish" : "tag bearish"}>
              {shownEntry.bias === "bullish" ? "Buy" : "Sell"} · {shownEntry.grade ?? 1}/10
            </strong>
            <span>{shownEntry.gradeWhy}</span>
          </button>
        ) : (
          <span className="bottom-note">No active setup</span>
        )}
        <span className="bottom-note">Double-tap the chart to reset. Long-press for the crosshair.</span>
      </footer>

      {searchOpen && (
        <div className="search-modal" role="dialog" aria-label="Symbol search">
          <div className="search-card">
            <div className="sheet-head">
              <strong>Symbol search</strong>
              <button className="tool-btn" onClick={() => setSearchOpen(false)}>
                Close
              </button>
            </div>
            <form
              className="search-form"
              onSubmit={(event) => {
                event.preventDefault();
                applyCustomSymbol();
              }}
            >
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search BTC, XAUUSD, EURUSD…"
                aria-label="Search symbol"
              />
            </form>
            <div className="search-list">
              {MARKET_GROUPS.map((group) => {
                const items = filteredMarkets.filter((item) => item.group === group);
                if (items.length === 0) return null;
                return (
                  <div key={group}>
                    <p className="search-group">{group}</p>
                    {items.map((item) => (
                      <button
                        key={item.id}
                        className={item.id === symbol ? "search-row active" : "search-row"}
                        onClick={() => chooseSymbol(item.id)}
                      >
                        <strong>{item.label}</strong>
                        <span>{item.name}</span>
                      </button>
                    ))}
                  </div>
                );
              })}
              {filteredMarkets.length === 0 && (
                <button className="search-row" onClick={applyCustomSymbol}>
                  <strong>{query.toUpperCase() || "Symbol"}</strong>
                  <span>Open this symbol</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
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
        <strong className={buy ? "tag bullish" : "tag bearish"}>{entryGradeLabel(item)}</strong>
        <span>{shown ? "Shown on chart" : "Also active"}</span>
      </div>
      <p className="grade-why">{item.gradeWhy}</p>
      {item.entry !== undefined && item.stopLoss !== undefined && item.takeProfit !== undefined && (
        <dl>
          <div>
            <dt>Entry</dt>
            <dd>{formatPrice(item.entry, symbol)}</dd>
          </div>
          <div>
            <dt>Stop</dt>
            <dd>{formatPrice(item.stopLoss, symbol)}</dd>
          </div>
          <div>
            <dt>Target</dt>
            <dd>{formatPrice(item.takeProfit, symbol)}</dd>
          </div>
          <div>
            <dt>R:R</dt>
            <dd>1:{item.riskReward ?? 2}</dd>
          </div>
        </dl>
      )}
      <p>
        <strong>Why. </strong>
        {(item.reasons ?? [item.why]).join(" ")}
      </p>
    </button>
  );
}

function ExplanationCard({ item, symbol }: { item: DetectedItem; symbol: string }) {
  return (
    <article className="explain">
      <h3>{displayTitle(item)}</h3>
      <p>{item.what}</p>
      <p>{item.why}</p>
      <p className="feed-price">{formatPrice(item.price, symbol)}</p>
    </article>
  );
}
