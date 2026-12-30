/** Everything that turns values into words, and typed words into values. */

import { NO_COMMAS, normalizeXianRecipient, type NameTerm } from "@xian-tech/client";

const DAY_MS = 86_400_000;
const ACCOUNT = /^[0-9a-f]{64}$/;
const CONTRACT = /^con_[a-z0-9_]{1,60}$/;

/** What is typed into the search field, as a name can be spelled. */
export const typedName = (text: string) => text.trim().replace(/^@/, "").toLowerCase();

/** Why the text is no name, or null when it can be one. */
export function nameProblem(text: string): string | null {
  const name = typedName(text);
  if (!/^[a-z0-9]*$/.test(name)) return "Only a to z and digits can be in a name.";
  if (name.length < 3) return "A name has at least 3 characters.";
  return name.length > 32 ? "A name has at most 32 characters." : null;
}

/** The account or contract in a field, or null. A gift to a mistyped address would be lost. */
export function parseAddress(text: string): string | null {
  const address = normalizeXianRecipient(text);
  return ACCOUNT.test(address) || CONTRACT.test(address) ? address : null;
}

/** Digits in groups of three, with at most four decimals. */
export function amountText(amount: bigint | string): string {
  const [whole = "0", fraction = ""] = String(amount).split(".");
  const shown = fraction.slice(0, 4).replace(/0+$/, "");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return shown ? `${grouped}.${shown}` : grouped;
}

export const xian = (amount: bigint | string) => `${amountText(amount)} XIAN`;

/** The whole amount above zero that a person typed, or null. */
export function parseWhole(text: string): bigint | null {
  const typed = text.trim();
  if (!/^\d{1,40}$/.test(typed)) return null;
  return BigInt(typed) || null;
}

export function wholeProblem(text: string, lowest = 1n): string | null {
  if (text.includes(",")) return NO_COMMAS;
  const amount = parseWhole(text);
  if (amount === null) return "Enter whole XIAN, without decimals.";
  return amount < lowest ? `At least ${xian(lowest)}.` : null;
}

/** An amount to send as its canonical text, or null. */
export function parseAmount(text: string): string | null {
  const [, whole, fraction = ""] = /^(\d{1,40})(?:\.(\d{1,30}))?$/.exec(text.trim()) ?? [];
  if (whole === undefined) return null;
  const amount = [whole.replace(/^0+(?=\d)/, ""), fraction.replace(/0+$/, "")].filter(Boolean).join(".");
  return amount === "0" ? null : amount;
}

/** The address of a website and the host to show for it, or null for anything but https. */
export function safeLink(text: unknown): { href: string; host: string } | null {
  try {
    const url = new URL(String(text));
    return url.protocol === "https:" && !url.username && !url.password ? { href: url.href, host: url.host } : null;
  } catch {
    return null;
  }
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const dateText = (date: Date) => DATE.format(date);

const TIME = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
export const timeText = (date: Date) => TIME.format(date);

const count = (value: number, unit: string) => `${value} ${unit}${value === 1 ? "" : "s"}`;
export const plural = count;

/** The two largest units: "3 days", "1 day 12 hours", "5 minutes", "40 seconds". */
export function duration(milliseconds: number): string {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  if (seconds < 60) return count(seconds, "second");
  const units = [[86400, "day"], [3600, "hour"], [60, "minute"]] as const;
  const first = units.findIndex(([size]) => seconds >= size);
  const [size, unit] = units[first]!;
  const next = units[first + 1];
  const rest = next ? Math.floor((seconds % size) / next[0]) : 0;
  return `${count(Math.floor(seconds / size), unit)}${rest && next ? ` ${count(rest, next[1])}` : ""}`;
}

/** Whether a name ends within a month, when its owner should act. */
export const endsSoon = (expires: Date | "forever" | null, now: number) =>
  expires instanceof Date && expires.getTime() - now < 30 * DAY_MS;

/** Whether a name lasts long enough for an auction of `days`: the contract wants 30 more. */
export const lastsFor = (expires: Date | "forever" | null, days: number, now: number) =>
  expires === "forever" || (expires !== null && expires.getTime() - now >= (days + 30) * DAY_MS);

/** "1 year" for the usual period, otherwise its days. */
export const periodText = (days: number) => (days % 365 === 0 ? count(days / 365, "year") : count(days, "day"));

export const termText = (term: NameTerm, days: number) => (term === "forever" ? "forever" : periodText(days));
