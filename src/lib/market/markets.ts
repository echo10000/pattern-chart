export type MarketGroup = "Crypto" | "Metals" | "Forex" | "Indices";

export type MarketKind = "crypto" | "spot";

export type Market = {
  id: string;
  label: string;
  name: string;
  group: MarketGroup;
  digits: number;
  kind: MarketKind;
  /** Symbol on the public spot/forex/index feed, when this is not a crypto pair. */
  biquote?: string;
  /** OKX index id used only if the primary spot feed fails. */
  okxIndex?: string;
};

export const MARKETS: Market[] = [
  { id: "BTCUSDT", label: "BTC", name: "Bitcoin", group: "Crypto", digits: 2, kind: "crypto" },
  { id: "ETHUSDT", label: "ETH", name: "Ethereum", group: "Crypto", digits: 2, kind: "crypto" },
  { id: "SOLUSDT", label: "SOL", name: "Solana", group: "Crypto", digits: 3, kind: "crypto" },
  { id: "BNBUSDT", label: "BNB", name: "BNB", group: "Crypto", digits: 2, kind: "crypto" },
  { id: "XRPUSDT", label: "XRP", name: "XRP", group: "Crypto", digits: 4, kind: "crypto" },
  { id: "DOGEUSDT", label: "DOGE", name: "Dogecoin", group: "Crypto", digits: 5, kind: "crypto" },
  { id: "ADAUSDT", label: "ADA", name: "Cardano", group: "Crypto", digits: 4, kind: "crypto" },
  { id: "AVAXUSDT", label: "AVAX", name: "Avalanche", group: "Crypto", digits: 3, kind: "crypto" },
  { id: "LINKUSDT", label: "LINK", name: "Chainlink", group: "Crypto", digits: 3, kind: "crypto" },
  { id: "PAXGUSDT", label: "PAXG", name: "PAX Gold", group: "Crypto", digits: 2, kind: "crypto" },
  {
    id: "XAUUSD",
    label: "XAUUSD",
    name: "Spot gold",
    group: "Metals",
    digits: 2,
    kind: "spot",
    biquote: "XAUUSD",
    okxIndex: "XAU-USD",
  },
  {
    id: "XAGUSD",
    label: "XAGUSD",
    name: "Spot silver",
    group: "Metals",
    digits: 3,
    kind: "spot",
    biquote: "XAGUSD",
    okxIndex: "XAG-USD",
  },
  {
    id: "EURUSD",
    label: "EURUSD",
    name: "Euro / US dollar",
    group: "Forex",
    digits: 5,
    kind: "spot",
    biquote: "EURUSD",
    okxIndex: "EUR-USD",
  },
  {
    id: "GBPUSD",
    label: "GBPUSD",
    name: "British pound / US dollar",
    group: "Forex",
    digits: 5,
    kind: "spot",
    biquote: "GBPUSD",
  },
  {
    id: "USDJPY",
    label: "USDJPY",
    name: "US dollar / Japanese yen",
    group: "Forex",
    digits: 3,
    kind: "spot",
    biquote: "USDJPY",
    okxIndex: "USD-JPY",
  },
  {
    id: "AUDUSD",
    label: "AUDUSD",
    name: "Australian dollar / US dollar",
    group: "Forex",
    digits: 5,
    kind: "spot",
    biquote: "AUDUSD",
    okxIndex: "AUD-USD",
  },
  {
    id: "USDCAD",
    label: "USDCAD",
    name: "US dollar / Canadian dollar",
    group: "Forex",
    digits: 5,
    kind: "spot",
    biquote: "USDCAD",
  },
  {
    id: "USDCHF",
    label: "USDCHF",
    name: "US dollar / Swiss franc",
    group: "Forex",
    digits: 5,
    kind: "spot",
    biquote: "USDCHF",
  },
  {
    id: "US500",
    label: "US500",
    name: "S&P 500",
    group: "Indices",
    digits: 2,
    kind: "spot",
    biquote: "US500",
    okxIndex: "US500-USD",
  },
  {
    id: "US100",
    label: "US100",
    name: "Nasdaq 100",
    group: "Indices",
    digits: 2,
    kind: "spot",
    biquote: "USTEC",
    okxIndex: "US100-USD",
  },
  {
    id: "US30",
    label: "US30",
    name: "Dow Jones",
    group: "Indices",
    digits: 2,
    kind: "spot",
    biquote: "US30",
  },
  {
    id: "UK100",
    label: "UK100",
    name: "FTSE 100",
    group: "Indices",
    digits: 2,
    kind: "spot",
    biquote: "UK100",
  },
];

export const MARKET_GROUPS: MarketGroup[] = ["Crypto", "Metals", "Forex", "Indices"];

const BY_ID = new Map(MARKETS.map((market) => [market.id, market]));

export function marketById(symbol: string): Market | undefined {
  return BY_ID.get(symbol);
}

export function isSpotMarket(symbol: string): boolean {
  return marketById(symbol)?.kind === "spot";
}

export function priceDigits(price: number, symbol: string): number {
  const known = marketById(symbol);
  if (known) return known.digits;
  const abs = Math.abs(price);
  if (abs >= 1000) return 2;
  if (abs >= 100) return 3;
  if (abs >= 1) return 5;
  if (abs >= 0.1) return 5;
  return 6;
}
