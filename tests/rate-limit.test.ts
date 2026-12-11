import { describe, expect, it, vi } from "vitest";
import { rateLimit } from "@/server/rate-limit";
import { validateEnv } from "@/server/env";

describe("rateLimit", () => {
  it("allows up to the limit then blocks", () => {
    const ip = `192.0.2.${Math.floor(Math.random() * 200) + 1}`;
    for (let i = 0; i < 5; i++) expect(rateLimit("test", ip, 5, 60_000)).toBe(true);
    expect(rateLimit("test", ip, 5, 60_000)).toBe(false);
  });

  it("keys are independent per bucket and IP", () => {
    expect(rateLimit("test-a", "198.51.100.1", 1, 60_000)).toBe(true);
    expect(rateLimit("test-b", "198.51.100.1", 1, 60_000)).toBe(true);
    expect(rateLimit("test-a", "198.51.100.2", 1, 60_000)).toBe(true);
  });
});

describe("validateEnv", () => {
  it("throws in production when required vars are missing", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "");
    expect(() => validateEnv()).toThrow(/DATABASE_URL/);
    vi.unstubAllEnvs();
  });
});
