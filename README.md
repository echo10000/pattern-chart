# Live Pattern Chart

Live chart with rule-based pattern, market-structure, and confluence labels.

This is an educational chart-review tool. Labels and “Possible Entry” zones are deterministic rules on public OHLCV candles. They are not financial advice and do not guarantee results.

## Run locally

```bash
npm install
npm run dev
```

Open the Vite URL shown in the terminal.

## Static hosting

The production build is a standalone static site. The browser loads historical candles from CORS-enabled public APIs and refreshes live candles from those same public feeds. No API keys or backend are required.

```bash
npm run build
```

The site is written to `dist/`. Asset URLs are relative (`base: './'`), so the same build works at a GitHub Pages project path such as `https://echo10000.github.io/pattern-chart/`.

Pushes to `main` deploy `dist/` with `.github/workflows/deploy.yml`. GitHub Pages is published from that workflow at `https://echo10000.github.io/pattern-chart/`.

## Android app

The Android app bundles the same web build inside the APK. It does not load the GitHub Pages site. Market data still comes from the network.

```bash
npm install
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. The app name is Pattern Chart. It needs the Internet permission, which the project already declares. Live requests use HTTPS, and the WebView origin is `https://localhost`.

## Install on Android

1. Open `https://echo10000.github.io/pattern-chart/` in Chrome.
2. Open the Chrome menu and choose **Install app** or **Add to Home screen**.
3. Open Pattern Chart from the home screen. It launches full screen.

The service worker caches the app shell only. Candle requests go to the network and are not stored, so the chart does not reopen on stale prices.

## Markets

Crypto pairs load from public exchange APIs: Binance Vision, Binance, Bybit, OKX, Gate, and Kraken. Live crypto candles stream over public WebSockets, with REST polling if every socket fails.

Spot gold, silver, forex, and indices load from a public CORS feed (`biquote.io`) with no API key. If that feed fails, symbols that OKX publishes as USD indexes fall back to OKX index candles. `XAUUSD` is spot gold. `PAXGUSDT` stays available as the gold-backed crypto pair.

Default timeframe: 5m. Timeframes: 1m, 5m, 15m, 1h, 4h.

## Entry grades

Each Possible buy or Possible sell keeps the detector’s strength score. That score is the number of reasons, plus 3 if the side matches structure bias, plus 2 for a trend or break reason, plus 2 for a liquidity sweep, plus 1 for a confirming candle. Setups the detector emits usually score from 4 to 12.

The 1–10 grade rescales that score:

`grade = round(1 + (clamp(strength, 4, 12) - 4) * 9 / 8)`

| Strength | Grade |
| --- | --- |
| 4 | 1 |
| 5 | 2 |
| 6 | 3 |
| 7 | 4 |
| 8 | 6 |
| 9 | 7 |
| 10 | 8 |
| 11 | 9 |
| 12 | 10 |

The grade counts how many conditions lined up. It is not a win probability. Weak setups stay visible.
