/** Turns the statistics into what the charts draw. */

import type { HeldName, NamePurchase } from "@xian-tech/client";

/** One bar of a small chart. */
export interface Bar {
  label: string;
  /** What the label is short for. */
  title: string;
  value: number;
}

export interface GrowthPoint {
  at: number;
  /** Names bought until then. */
  names: number;
  /** Whole XIAN paid until then, or null if a price is unknown. */
  paid: bigint | null;
}

/** What had been bought at evenly spaced times from the first purchase until now. Takes the oldest purchase first. */
export function growth(purchases: NamePurchase[], now: number, steps = 60): GrowthPoint[] {
  const dated = purchases.flatMap((purchase) => (purchase.at ? [{ ...purchase, time: purchase.at.getTime() }] : []));
  if (!dated.length) return [];
  const start = dated[0]!.time;
  const points: GrowthPoint[] = [];
  let next = 0;
  let names = 0;
  let paid: bigint | null = 0n;
  for (let step = 0; step <= steps; step++) {
    const at = start + ((Math.max(now, start) - start) * step) / steps;
    for (; next < dated.length && dated[next]!.time <= at; next++) {
      const { renewal, price } = dated[next]!;
      if (!renewal) names++;
      paid = paid === null || price === null ? null : paid + price;
    }
    points.push({ at, names, paid });
  }
  return points;
}

const SHORTEST = 3;
const LONG = 10;

/** How many names there are of each length, long ones together. */
export function lengths(names: string[]): Bar[] {
  return Array.from({ length: LONG - SHORTEST + 1 }, (_, index) => {
    const length = SHORTEST + index;
    const last = length === LONG;
    return {
      label: last ? `${length}+` : String(length),
      title: last ? `${length} characters or more` : `${length} characters`,
      value: names.filter((name) => (last ? name.length >= length : name.length === length)).length
    };
  });
}

const MONTHS = 13;
const SHORT = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const FULL = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** How many names end in this month and the twelve after it, and how many later. */
export function endings(expiries: HeldName["expires"][], now: number): { months: Bar[]; later: number } {
  const today = new Date(now);
  const first = today.getUTCFullYear() * 12 + today.getUTCMonth();
  const months = Array.from({ length: MONTHS }, (_, index) => {
    const month = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + index);
    return { label: SHORT.format(month), title: FULL.format(month), value: 0 };
  });
  let later = 0;
  for (const expires of expiries) {
    if (!(expires instanceof Date)) continue;
    const month = months[Math.max(0, expires.getUTCFullYear() * 12 + expires.getUTCMonth() - first)];
    if (month) month.value++;
    else later++;
  }
  return { months, later };
}

/** Round numbers from 0 up to at least the highest value. */
export function axisTicks(highest: number): number[] {
  const rough = Math.max(highest / 4, 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((size) => size >= rough && Number.isInteger(size))!;
  return Array.from({ length: Math.max(Math.ceil(highest / step), 1) + 1 }, (_, index) => index * step);
}
