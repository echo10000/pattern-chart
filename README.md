# Live Pattern Chart

Real-time crypto chart with rule-based pattern, market-structure, and confluence labels.

This is an educational chart-review tool. Labels and “Possible Entry” zones are deterministic rules on public OHLCV candles. They are not financial advice and do not guarantee results.

## Run locally

```bash
npm install
npm run dev
```

Open the Vite URL shown in the terminal.

## Static hosting

The production build is a standalone static site. The browser loads historical candles from CORS-enabled public exchange APIs and streams live candles over public WebSockets. No API keys or backend are required.

```bash
npm run build
```

The site is written to `dist/`. Asset URLs are relative (`base: './'`), so the same build works at a GitHub Pages project path such as `https://echo10000.github.io/pattern-chart/`.

Pushes to `main` deploy `dist/` with `.github/workflows/deploy.yml`. GitHub Pages is published from that workflow at `https://echo10000.github.io/pattern-chart/`.

## Market data

1. Historical candles: Binance Vision, then Binance, Bybit, OKX, Gate, and Kraken public REST endpoints.
2. Live candles: `wss://data-stream.binance.vision`, then other public WebSockets.
3. If every WebSocket fails, the chart polls public REST endpoints.

Default symbols: `BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `PAXGUSDT`. Timeframes: 1m, 5m, 15m, 1h, 4h.
