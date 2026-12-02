import { describe, it, expect } from "vitest";
import {
  sourceFromUrl,
  SOURCE_EXAMPLES,
  parsePoseidonChapterNumbers,
  parsePoseidonChapterImages,
} from "./import-sources.server";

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

// Poseidon pages preload images out of order and only link ~50 chapters.
describe("Poseidon parsing", () => {
  const a = "/api/chapters/demo/cmabcdefghijklmnopqrst/11111111-1111-1111-1111-111111111111";
  const b = "/api/chapters/demo/cmabcdefghijklmnopqrst/22222222-2222-2222-2222-222222222222";
  const other = "/api/chapters/demo/cmzzzzzzzzzzzzzzzzzzzz/33333333-3333-3333-3333-333333333333";

  it("reads every chapter number from the serialized data", () => {
    const html = Array.from({ length: 120 }, (_, i) => `{\\"id\\":\\"cm${String(i).padStart(22, "0")}\\",\\"number\\":${i + 1}}`).join(",");
    const nums = parsePoseidonChapterNumbers(`<a href="/serie/demo/chapter/3">x</a>${html}`, "demo");
    expect(nums.length).toBe(120);
    expect(nums.at(-1)).toBe(120);
  });

  it("keeps pages in reading order, not preload order", () => {
    const html = `<link rel="preload" href="${b}"/><link rel="preload" href="${other}"/>` +
      `{\\"images\\":[{\\"originalUrl\\":\\"${a}\\",\\"order\\":0},{\\"originalUrl\\":\\"${b}\\",\\"order\\":1}]}`;
    expect(parsePoseidonChapterImages(html, "demo")).toEqual([
      `https://poseidon-scans.net${a}`,
      `https://poseidon-scans.net${b}`,
    ]);
  });

  it("falls back to numbered <img> tags", () => {
    const html = `<img src="${b}" alt="Chapter Image 2"/><img src="${a}" alt="Chapter Image 1"/>`;
    expect(parsePoseidonChapterImages(html, "demo")[0]).toBe(`https://poseidon-scans.net${a}`);
  });
});
