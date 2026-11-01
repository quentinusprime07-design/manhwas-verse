import { describe, expect, it } from "vitest";
import { hasPremiumAccess } from "./premium";

describe("X-Manhwa access", () => {
  const now = Date.parse("2026-10-07T16:19:00Z");
  it("denies a non-premium reader", () => {
    expect(hasPremiumAccess({ is_premium: false }, false, now)).toBe(false);
  });
  it("allows an active premium member", () => {
    expect(hasPremiumAccess({ is_premium: true, premium_until: "2026-10-08T16:19:00Z" }, false, now)).toBe(true);
  });
  it("denies an expired membership including its exact expiry", () => {
    expect(hasPremiumAccess({ is_premium: true, premium_until: "2026-10-07T16:19:00Z" }, false, now)).toBe(false);
  });
  it("allows premium with no expiration", () => {
    expect(hasPremiumAccess({ is_premium: true, premium_until: null }, false, now)).toBe(true);
  });
  it("allows admins", () => {
    expect(hasPremiumAccess(null, true, now)).toBe(true);
  });
});