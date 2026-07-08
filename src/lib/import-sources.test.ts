import { describe, it, expect } from "vitest";
import { sourceFromUrl, SOURCE_EXAMPLES } from "./import-sources.server";

// Fast, offline checks: URL parsing routes each example to the right source.
describe("sourceFromUrl", () => {
  it("routes Anime-Sama URLs", () => {
    expect(sourceFromUrl(SOURCE_EXAMPLES["anime-sama"])).toBe("anime-sama");
    expect(sourceFromUrl("https://anime-sama.fr/catalogue/naruto/scan/")).toBe("anime-sama");
  });

  it("routes Phenix Scans URLs", () => {
    expect(sourceFromUrl(SOURCE_EXAMPLES["phenix-scans"])).toBe("phenix-scans");
    expect(sourceFromUrl("https://api.phenix-scans.co/api/manga/xyz")).toBe("phenix-scans");
  });

  it("routes Raijin Scans URLs", () => {
    expect(sourceFromUrl(SOURCE_EXAMPLES["raijin-scans"])).toBe("raijin-scans");
  });

  it("routes Poseidon Scans URLs", () => {
    expect(sourceFromUrl(SOURCE_EXAMPLES["poseidon-scans"])).toBe("poseidon-scans");
    expect(sourceFromUrl("https://poseidon-scans.net/serie/abc/chapter/3")).toBe("poseidon-scans");
  });

  it("returns null for a plain title", () => {
    expect(sourceFromUrl("One Piece")).toBeNull();
  });

  it("ignores surrounding text around a URL", () => {
    expect(sourceFromUrl("voici: https://phenix-scans.co/manga/abc merci")).toBe("phenix-scans");
  });
});

// Live smoke test: verifies each source still returns chapters from its example
// URL. Network-dependent, so opt-in via RUN_SOURCE_SMOKE=1 to avoid flaky CI.
const live = process.env.RUN_SOURCE_SMOKE === "1" ? describe : describe.skip;

live("runSourceSmokeTest (live)", () => {
  it("finds chapters for every source", async () => {
    const { runSourceSmokeTest } = await import("./import-sources.server");
    const results = await runSourceSmokeTest();
    for (const r of results) {
      expect(r.ok, `${r.source} should find chapters (${r.error ?? ""})`).toBe(true);
      expect(r.count).toBeGreaterThan(0);
    }
  }, 120_000);
});
