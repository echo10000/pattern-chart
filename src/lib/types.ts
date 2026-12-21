export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h";

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type LayerId =
  | "fvg"
  | "structure"
  | "orderBlocks"
  | "liquidity"
  | "sr"
  | "candles"
  | "entries";

export type Bias = "bullish" | "bearish";

export type SwingPoint = {
  index: number;
  time: number;
  price: number;
  kind: "high" | "low";
};

export type PatternKind =
  | "fvg"
  | "bos"
  | "choch"
  | "swing"
  | "orderBlock"
  | "liquidity"
  | "sr"
  | "candle"
  | "entry";

export type DetectedItem = {
  id: string;
  kind: PatternKind;
  layer: LayerId;
  title: string;
  bias: Bias | "neutral";
  time: number;
  endTime?: number;
  price: number;
  priceHigh?: number;
  priceLow?: number;
  what: string;
  why: string;
  reasons?: string[];
  invalidation?: string;
  strength?: number;
  /** 1–10 count of how many entry conditions lined up. Not a win probability. */
  grade?: number;
  gradeWhy?: string;
  entry?: number;
  stopLoss?: number;
  takeProfit?: number;
  riskReward?: number;
  active?: boolean;
};

export type AnalysisResult = {
  items: DetectedItem[];
  swings: SwingPoint[];
  latestEntry: DetectedItem | null;
  activeEntries: DetectedItem[];
};

export type OverlayBox = {
  id: string;
  t1: number;
  t2: number;
  p1: number;
  p2: number;
  fill: string;
  stroke: string;
  label: string;
  selected?: boolean;
};

export type OverlayLine = {
  id: string;
  t1: number;
  t2: number;
  price: number;
  color: string;
  label: string;
  dashed?: boolean;
  selected?: boolean;
};

export type OverlayMark = {
  id: string;
  time: number;
  price: number;
  text: string;
  color: string;
  side: "above" | "below";
  selected?: boolean;
};

export type OverlayPosition = {
  id: string;
  t1: number;
  entry: number;
  stop: number;
  target: number;
  bias: "bullish" | "bearish";
  title: string;
  gradeLabel: string;
  whyLabel: string;
  entryLabel: string;
  stopLabel: string;
  targetLabel: string;
  rrLabel: string;
  selected?: boolean;
};

export type OverlayModel = {
  boxes: OverlayBox[];
  lines: OverlayLine[];
  marks: OverlayMark[];
  positions: OverlayPosition[];
};

export type ConnectionState = {
  status: "connecting" | "live" | "polling" | "error";
  source: string;
  detail: string;
};
