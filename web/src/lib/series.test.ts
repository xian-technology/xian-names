import type { NamePurchase } from "@xian-tech/client";
import { expect, it } from "vitest";

import { axisTicks, endings, growth, lengths } from "./series";

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1);
const bought = (day: number, price: bigint | null, renewal = false): NamePurchase =>
  ({ name: "x", account: "a", price, days: 365, renewal, at: new Date(START + day * DAY) });

it("adds up names and payments over time, renewals only as payments", () => {
  const points = growth([bought(0, 500n), bought(50, 10_000n), bought(75, 500n, true)], START + 100 * DAY, 4);
  expect(points.map(({ at, names, paid }) => [(at - START) / DAY, names, paid])).toEqual([
    [0, 1, 500n], [25, 1, 500n], [50, 2, 10_500n], [75, 2, 11_000n], [100, 2, 11_000n]
  ]);
});

it("draws nothing without dates, and no payments when one is unknown", () => {
  expect(growth([], START)).toEqual([]);
  expect(growth([{ ...bought(0, 1n), at: null }], START)).toEqual([]);
  expect(growth([bought(0, 500n), bought(1, null)], START + 2 * DAY, 2).map(({ paid }) => paid)).toEqual([500n, null, null]);
});

it("counts names by length without leaving one out", () => {
  expect(lengths(["abc", "abcde", "fghij", "x".repeat(10), "x".repeat(32)]).map(({ label, value }) => [label, value])).toEqual([
    ["3", 1], ["4", 0], ["5", 2], ["6", 0], ["7", 0], ["8", 0], ["9", 0], ["10+", 2]
  ]);
});

it("puts names into the month they end in, and counts the later ones", () => {
  const now = Date.UTC(2026, 10, 15);
  const { months, later } = endings([new Date(Date.UTC(2026, 10, 30)), new Date(Date.UTC(2027, 0, 1)), new Date(Date.UTC(2027, 10, 14)), new Date(Date.UTC(2027, 11, 1)), "forever", null], now);
  expect(months).toHaveLength(13);
  expect(months.filter(({ value }) => value).map(({ label, title, value }) => [label, title, value])).toEqual([
    ["Nov", "November 2026", 1], ["Jan", "January 2027", 1], ["Nov", "November 2027", 1]
  ]);
  expect(later).toBe(1);
});

it.each([[0, [0, 1]], [1, [0, 1]], [3, [0, 1, 2, 3]], [8, [0, 2, 4, 6, 8]], [10, [0, 5, 10]], [16, [0, 5, 10, 15, 20]], [40_000, [0, 10_000, 20_000, 30_000, 40_000]], [84_000, [0, 25_000, 50_000, 75_000, 100_000]]])(
  "marks an axis up to %d with round numbers", (highest, ticks) => expect(axisTicks(highest)).toEqual(ticks)
);
