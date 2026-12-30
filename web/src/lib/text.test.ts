import { expect, it } from "vitest";

import {
  amountText, dateText, duration, endsSoon, lastsFor, nameProblem, parseAddress, parseAmount, parseWhole, periodText, safeLink, typedName, wholeProblem
} from "./text";

const DAY = 86_400_000;

it("understands how people type names", () => {
  expect(typedName(" @Mila ")).toBe("mila");
  expect(nameProblem("mila")).toBeNull();
  expect(nameProblem("a".repeat(32))).toBeNull();
  expect(nameProblem("ab")).toMatch(/at least 3/);
  expect(nameProblem("a".repeat(33))).toMatch(/at most 32/);
  for (const text of ["mi-la", "mila.x", "müller", "my name", "раyраl"]) expect(nameProblem(text)).toMatch(/Only a to z/);
});

it("accepts only whole addresses", () => {
  expect(parseAddress(` ${"A".repeat(64)} `)).toBe("a".repeat(64));
  expect(parseAddress("con_dao")).toBe("con_dao");
  for (const text of ["a".repeat(63), "mila", "", "con_"]) expect(parseAddress(text)).toBeNull();
});

it("groups amounts", () => {
  expect([amountText(1234567n), amountText("999"), amountText("1000.50001")]).toEqual(["1,234,567", "999", "1,000.5"]);
});

it("reads whole amounts and says what is wrong", () => {
  expect([parseWhole(" 0100 "), parseWhole("0"), parseWhole("1.5"), parseWhole("")]).toEqual([100n, null, null, null]);
  expect(wholeProblem("126", 126n)).toBeNull();
  expect(wholeProblem("125", 126n)).toBe("At least 126 XIAN.");
  expect(wholeProblem("1.5")).toMatch(/whole XIAN/);
  expect(wholeProblem("1,000")).toMatch(/comma|point/i);
});

it("reads amounts to send", () => {
  expect([parseAmount("007.50"), parseAmount("0.0"), parseAmount("1,5"), parseAmount("-1"), parseAmount(".5")]).toEqual(["7.5", null, null, null, null]);
});

it("links only to ordinary websites and shows the real host", () => {
  expect(safeLink("https://mila.example/x")).toEqual({ href: "https://mila.example/x", host: "mila.example" });
  for (const text of ["http://a.b", "javascript:alert(1)", "https://bank.example@evil.example", "mila.example", undefined]) expect(safeLink(text)).toBeNull();
});

it("says how long something takes", () => {
  expect([0, 1, 90, 3600, 90000, 3 * 86400].map((seconds) => duration(seconds * 1000)))
    .toEqual(["0 seconds", "1 second", "1 minute", "1 hour", "1 day 1 hour", "3 days"]);
  expect(periodText(365)).toBe("1 year");
  expect(periodText(730)).toBe("2 years");
  expect(periodText(30)).toBe("30 days");
  expect(dateText(new Date("2027-12-30T23:59:00Z"))).toBe("30 Dec 2027");
});

it("knows when a name needs care", () => {
  expect([endsSoon(new Date(29 * DAY), 0), endsSoon(new Date(30 * DAY), 0), endsSoon("forever", 0), endsSoon(null, 0)]).toEqual([true, false, false, false]);
  expect([lastsFor(new Date(37 * DAY), 7, 0), lastsFor(new Date(37 * DAY - 1), 7, 0), lastsFor("forever", 14, 0), lastsFor(null, 1, 0)]).toEqual([true, false, true, false]);
});
