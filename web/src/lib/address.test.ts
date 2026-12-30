import { afterEach, expect, it, vi } from "vitest";

import { addressOf, labelAt } from "./address";

afterEach(() => vi.unstubAllEnvs());

it("reads the name from the address of a page", () => {
  vi.stubEnv("VITE_NAME_DOMAIN", "example.com");
  expect(labelAt("alice.example.com")).toBe("alice");
  expect(labelAt("a.alice.example.com")).toBe("a.alice");
  for (const site of ["example.com", "names.example.org", "aliceexample.com", "alice.example.com.evil.org"]) expect(labelAt(site), site).toBeNull();
});

it("gives a name its address, or a path on this site without a domain for names", () => {
  expect(addressOf("alice")).toBe(`${location.origin}/alice`);
  expect(labelAt("alice.example.com")).toBeNull();
  vi.stubEnv("VITE_NAME_DOMAIN", "example.com");
  expect(addressOf("alice")).toBe(`${location.protocol}//alice.example.com`);
});
