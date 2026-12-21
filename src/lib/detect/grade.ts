import type { DetectedItem } from "../types";

/**
 * Detector strength currently lands from 4 to 12:
 * reason count, +3 if the side matches structure bias, +2 for a trend/break reason,
 * +2 for a sweep, +1 for a confirming candle.
 *
 * Grade rescales that score onto 1–10:
 *   grade = round(1 + (clamp(strength, 4, 12) - 4) * 9 / 8)
 *
 * strength  4  5  6  7  8  9  10  11  12
 * grade     1  2  3  4  6  7   8   9  10
 *
 * The grade counts how many conditions lined up. It is not a win probability.
 */
export const GRADE_MIN_STRENGTH = 4;
export const GRADE_MAX_STRENGTH = 12;

export function gradeFromStrength(strength: number): number {
  const score = Math.min(GRADE_MAX_STRENGTH, Math.max(GRADE_MIN_STRENGTH, strength));
  return Math.round(1 + ((score - GRADE_MIN_STRENGTH) * 9) / (GRADE_MAX_STRENGTH - GRADE_MIN_STRENGTH));
}

export function gradeWhy(item: DetectedItem): string {
  const reasons = item.reasons ?? [item.why];
  const bits: string[] = [];
  if (reasons.some((reason) => /broke|pointing|trend/i.test(reason))) bits.push("trend agrees");
  if (reasons.some((reason) => /came back/i.test(reason))) bits.push("reacted at a zone");
  if (reasons.some((reason) => /sweep|dipped|poked/i.test(reason))) bits.push("swept liquidity");
  if (reasons.some((reason) => /confirm/i.test(reason))) bits.push("candle confirmed");
  if (bits.length === 0) return "few signals lined up";
  return bits.join(", ");
}

export function entryGradeLabel(item: DetectedItem): string {
  const grade = item.grade ?? gradeFromStrength(item.strength ?? GRADE_MIN_STRENGTH);
  const side = item.bias === "bullish" ? "Possible buy" : "Possible sell";
  return `${side} · Grade ${grade}/10`;
}
