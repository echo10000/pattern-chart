import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatPrice, normalizeSymbol } from "./constants";

describe("price formatting", () => {
  it("keeps forex, yen, and gold decimals readable", () => {
    assert.equal(formatPrice(1.06807, "EURUSD"), "1.06807");
    assert.equal(formatPrice(1.27753, "GBPUSD"), "1.27753");
    assert.equal(formatPrice(161.923, "USDJPY"), "161.923");
    assert.equal(formatPrice(3656.68, "XAUUSD"), "3,656.68");
    assert.equal(formatPrice(42.914, "XAGUSD"), "42.914");
    assert.equal(formatPrice(45977.07, "BTCUSDT"), "45,977.07");
  });

  it("accepts short index symbols and gold", () => {
    assert.equal(normalizeSymbol("xauusd"), "XAUUSD");
    assert.equal(normalizeSymbol("US30"), "US30");
    assert.equal(normalizeSymbol("eur/usd"), "EURUSD");
  });
});
