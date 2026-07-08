const ANIME_SAMA_BASE = "https://anime-sama.to/s2/scans";
const RAIJIN_BASE = "https://raijin-scans.fr";
const PHENIX_API = "https://api.phenix-scans.co";
const POSEIDON_BASE = "https://poseidon-scans.net";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

export type ImportSource = "auto" | "anime-sama" | "raijin-scans" | "phenix-scans" | "poseidon-scans";
export type ResolvedSource = Exclude<ImportSource, "auto">;
export type DetectedImport = { count: number; source: ResolvedSource; title: string };
type PhenixChapter = { id: string; number: number };

export async function assertImportAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error("Vérification du rôle impossible");
  if (!data) throw new Error("Accès refusé : administrateur requis");
}

function imageHeaders(referer: string): Record<string, string> {
  return {
    "User-Agent": UA,
    Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
    "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
    Referer: referer,
    "Sec-Fetch-Dest": "image",
    "Sec-Fetch-Mode": "no-cors",
    "Sec-Fetch-Site": "same-origin",
  };
}

function uniq(values: string[]) {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));
}

function decodePathPart(value: string) {
  try {
    return decodeURIComponent(value.replace(/\+/g, "%20"));
  } catch {
    return value;
  }
}

function firstUrl(value: string) {
  return value.match(/https?:\/\/\S+/i)?.[0]?.replace(/[),.;]+$/, "") ?? "";
}

function toTitleCase(value: string) {
  return value
    .toLowerCase()
    .replace(/\b[\p{L}\p{N}]/gu, (char) => char.toUpperCase());
}

function slugifySourceTitle(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function animeSamaTitleFromUrl(input: string) {
  const url = firstUrl(input) || input;
  const direct = url.match(/anime-sama\.[^/]+\/s2\/scans\/([^/?#]+)(?:\/|$)/i)?.[1];
  if (direct) return decodePathPart(direct);

  const scanPath = url.match(/anime-sama\.[^/]+\/catalogue\/([^/?#]+)\/scan/i)?.[1];
  return scanPath ? decodePathPart(scanPath).replace(/-/g, " ") : "";
}

function animeSamaTitleCandidates(input: string) {
  const fromUrl = animeSamaTitleFromUrl(input);
  const spaced = input.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  const fromUrlSpaced = fromUrl.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return uniq([
    fromUrl,
    fromUrlSpaced,
    toTitleCase(fromUrl),
    toTitleCase(fromUrlSpaced),
    input,
    spaced,
    toTitleCase(input),
    toTitleCase(spaced),
  ]);
}

function animeSamaPageUrl(title: string, chapter: number, page: number) {
  return `${ANIME_SAMA_BASE}/${encodeURIComponent(title)}/${chapter}/${page}.jpg`;
}

async function headOk(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { ...imageHeaders(`${ANIME_SAMA_BASE}/`), Range: "bytes=0-0" },
    });
    if (!(res.status === 200 || res.status === 206)) {
      await res.body?.cancel();
      return false;
    }
    const type = (res.headers.get("content-type") || "").toLowerCase();
    await res.body?.cancel();
    return type.startsWith("image") || type === "application/octet-stream";
  } catch {
    return false;
  }
}

async function lastIndex(probe: (n: number) => Promise<boolean>): Promise<number> {
  if (!(await probe(1))) return 0;
  let hi = 1;
  while (await probe(hi * 2)) {
    hi *= 2;
    if (hi > 100000) break;
  }
  let lo = hi;
  let high = hi * 2;
  while (lo < high) {
    const mid = Math.ceil((lo + high) / 2);
    if (await probe(mid)) lo = mid;
    else high = mid - 1;
  }
  return lo;
}

async function detectAnimeSama(title: string): Promise<DetectedImport | null> {
  for (const candidate of animeSamaTitleCandidates(title)) {
    const count = await lastIndex((n) => headOk(animeSamaPageUrl(candidate, n, 1)));
    if (count > 0) return { count, source: "anime-sama", title: candidate };
  }
  return null;
}

function raijinSlugCandidates(input: string) {
  const url = firstUrl(input) || input;
  const fromUrl = url.match(/raijin-scans\.fr\/manga\/([^/?#]+)/i)?.[1];
  return uniq([fromUrl ? decodePathPart(fromUrl) : "", input, slugifySourceTitle(input), slugifySourceTitle(input.replace(/[-_]+/g, " "))]);
}

function raijinChapterUrls(slug: string, chapter: number) {
  return [
    `${RAIJIN_BASE}/manga/${encodeURIComponent(slug)}/${chapter}/`,
    `${RAIJIN_BASE}/manga/${encodeURIComponent(slug)}/chapter-${chapter}/`,
  ];
}

function decodeHtmlAttribute(value: string) {
  return value
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&")
    .replace(/&#038;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
}

function extractImageUrls(html: string, baseUrl: string) {
  const raw = new Set<string>();
  const imgTags = html.match(/<img\b[^>]*>/gi) ?? [];

  for (const tag of imgTags) {
    const attrs = tag.matchAll(/(?:src|data-src|data-lazy-src|data-original)=["']([^"']+)["']/gi);
    for (const attr of attrs) raw.add(attr[1]);
  }

  const embeddedUrls = html.matchAll(/https?:\\?\/\\?\/[^"'\s<>]+?\.(?:jpe?g|png|webp)(?:\?[^"'\s<>]*)?/gi);
  for (const match of embeddedUrls) raw.add(match[0]);

  const images = Array.from(raw)
    .map((url) => decodeHtmlAttribute(url))
    .filter((url) => !url.startsWith("data:"))
    .map((url) => {
      try {
        return new URL(url, baseUrl).toString();
      } catch {
        return "";
      }
    })
    .filter((url) => /\.(?:jpe?g|png|webp)(?:\?|$)/i.test(url))
    .filter((url) => !/(?:avatar|banner|cover|favicon|logo|placeholder|profile|comment|discord)/i.test(url));

  return uniq(images);
}

function isRaijinBlocked(status: number, html: string) {
  return (
    status === 403 ||
    /vérification de sécurité|verification de securite|cloudflare|please enable cookies|you have been blocked/i.test(html)
  );
}

async function fetchRaijinChapter(slug: string, chapter: number): Promise<{ exists: boolean; urls: string[]; blocked: boolean }> {
  let blocked = false;
  for (const url of raijinChapterUrls(slug, chapter)) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
          "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
        },
      });
      const html = await res.text();
      if (isRaijinBlocked(res.status, html)) {
        blocked = true;
        continue;
      }
      if (!res.ok) continue;

      const urls = extractImageUrls(html, url);
      if (urls.length > 0 || /chapitre|chapter/i.test(html)) return { exists: true, urls, blocked: false };
    } catch {
      // Try the next URL shape.
    }
  }
  return { exists: false, urls: [], blocked };
}

async function detectRaijin(title: string): Promise<DetectedImport | null> {
  for (const slug of raijinSlugCandidates(title)) {
    const first = await fetchRaijinChapter(slug, 1);
    if (first.exists) {
      const count = await lastIndex(async (n) => (await fetchRaijinChapter(slug, n)).exists);
      return { count, source: "raijin-scans", title: slug };
    }
    if (first.blocked) break;
  }
  return null;
}

function phenixSlugCandidates(input: string) {
  const url = firstUrl(input) || input;
  const fromMangaUrl = url.match(/phenix-scans\.[a-z.]+\/manga\/([^/?#]+)/i)?.[1];
  const fromApiUrl = url.match(/api\.phenix-scans\.co\/api\/manga\/([^/?#]+)/i)?.[1];
  return uniq([
    fromMangaUrl ? decodePathPart(fromMangaUrl) : "",
    fromApiUrl ? decodePathPart(fromApiUrl) : "",
    input,
    slugifySourceTitle(input),
    slugifySourceTitle(input.replace(/[-_]+/g, " ")),
  ]);
}

async function phenixJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${PHENIX_API}${path}`, {
      headers: {
        "User-Agent": UA,
        Accept: "application/json, text/plain, */*",
        Origin: "https://phenix-scans.co",
        Referer: "https://phenix-scans.co/",
      },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { success?: boolean; data?: T } | T;
    if (typeof body === "object" && body && "success" in body && body.success === false) return null;
    if (typeof body === "object" && body && "data" in body) return (body.data ?? null) as T | null;
    return body as T;
  } catch {
    return null;
  }
}

async function fetchPhenixChapters(slug: string): Promise<{ mangaId: string; chapters: PhenixChapter[] } | null> {
  const manga = await phenixJson<{ id: string }>(`/api/manga/${encodeURIComponent(slug)}`);
  if (!manga?.id) return null;
  const chapters = (await phenixJson<PhenixChapter[]>(`/api/manga/${manga.id}/chapters`)) ?? [];
  return { mangaId: manga.id, chapters };
}

async function fetchPhenixChapterImages(chapterId: string): Promise<string[]> {
  const data = await phenixJson<{ images?: string[] }>(`/api/chapter/${chapterId}`);
  if (!data?.images) return [];
  return data.images.map((p) => (p.startsWith("http") ? p : `${PHENIX_API}/${p.replace(/^\/+/, "")}`));
}

async function detectPhenix(title: string): Promise<DetectedImport | null> {
  for (const slug of phenixSlugCandidates(title)) {
    const result = await fetchPhenixChapters(slug);
    if (result && result.chapters.length > 0) {
      const count = result.chapters.reduce((max, c) => Math.max(max, Math.floor(Number(c.number) || 0)), 0);
      return { count, source: "phenix-scans", title: slug };
    }
  }
  return null;
}

// --- Poseidon Scans (Next.js site behind Cloudflare) --------------------
// Direct fetch is blocked (403), so we scrape through Firecrawl. Chapter pages
// embed their page images as /api/chapters/{slug}/{chapterId}/{uuid}.
async function firecrawlScrapeLinks(url: string): Promise<string[]> {
  const key = process.env.FIRECRAWL_API_KEY;
  if (!key) throw new Error("Firecrawl non configuré (FIRECRAWL_API_KEY manquant)");
  const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ url, formats: ["links"] }),
  });
  if (!res.ok) return [];
  const body = (await res.json()) as { data?: { links?: string[] }; links?: string[] };
  return body.data?.links ?? body.links ?? [];
}

async function firecrawlScrapeHtml(url: string): Promise<string> {
  const key = process.env.FIRECRAWL_API_KEY;
  if (!key) throw new Error("Firecrawl non configuré (FIRECRAWL_API_KEY manquant)");
  const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ url, formats: ["html"] }),
  });
  if (!res.ok) return "";
  const body = (await res.json()) as { data?: { html?: string }; html?: string };
  return body.data?.html ?? body.html ?? "";
}

function poseidonSlugCandidates(input: string) {
  const url = firstUrl(input) || input;
  const fromUrl = url.match(/poseidon-scans\.[a-z.]+\/serie\/([^/?#]+)/i)?.[1];
  return uniq([
    fromUrl ? decodePathPart(fromUrl) : "",
    input,
    slugifySourceTitle(input),
    slugifySourceTitle(input.replace(/[-_]+/g, " ")),
  ]);
}

async function fetchPoseidonChapterNumbers(slug: string): Promise<number[]> {
  const links = await firecrawlScrapeLinks(`${POSEIDON_BASE}/serie/${encodeURIComponent(slug)}`);
  const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`/serie/${escaped}/chapter/(\\d+)`, "i");
  const nums = new Set<number>();
  for (const l of links) {
    const m = l.match(re);
    if (m) nums.add(Number(m[1]));
  }
  return Array.from(nums).sort((a, b) => a - b);
}

async function fetchPoseidonChapterImages(slug: string, chapter: number): Promise<string[]> {
  const html = await firecrawlScrapeHtml(`${POSEIDON_BASE}/serie/${encodeURIComponent(slug)}/chapter/${chapter}`);
  if (!html) return [];
  const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`/api/chapters/${escaped}/[a-z0-9]+/[a-f0-9-]{36}`, "gi");
  const matches = html.match(re) ?? [];
  return uniq(matches.map((p) => `${POSEIDON_BASE}${p}`));
}

async function detectPoseidon(title: string): Promise<DetectedImport | null> {
  for (const slug of poseidonSlugCandidates(title)) {
    const nums = await fetchPoseidonChapterNumbers(slug);
    if (nums.length > 0) return { count: Math.max(...nums), source: "poseidon-scans", title: slug };
  }
  return null;
}

// Identify the correct source directly from a pasted URL so "auto" never
// probes the wrong site (which sends imports toward a bad route).
export function sourceFromUrl(input: string): ResolvedSource | null {
  const url = firstUrl(input) || input;
  if (/anime-sama\.[a-z.]+/i.test(url)) return "anime-sama";
  if (/phenix-scans\.[a-z.]+|api\.phenix-scans\./i.test(url)) return "phenix-scans";
  if (/raijin-scans\.[a-z.]+/i.test(url)) return "raijin-scans";
  if (/poseidon-scans\.[a-z.]+/i.test(url)) return "poseidon-scans";
  return null;
}

function detectBySource(title: string, source: ResolvedSource): Promise<DetectedImport | null> {
  if (source === "anime-sama") return detectAnimeSama(title);
  if (source === "raijin-scans") return detectRaijin(title);
  if (source === "poseidon-scans") return detectPoseidon(title);
  return detectPhenix(title);
}

export async function detectImportSource(title: string, source: ImportSource): Promise<DetectedImport | null> {
  if (source !== "auto") return detectBySource(title, source);

  // In auto mode, if the input is a URL, trust its domain first.
  const urlSource = sourceFromUrl(title);
  if (urlSource) {
    const direct = await detectBySource(title, urlSource);
    if (direct) return direct;
  }

  return (
    (await detectAnimeSama(title)) ??
    (await detectPhenix(title)) ??
    (await detectPoseidon(title)) ??
    (await detectRaijin(title))
  );
}

// Example reading URLs used by the automated smoke test after each deploy.
export const SOURCE_EXAMPLES: Record<ResolvedSource, string> = {
  "anime-sama": "https://anime-sama.to/catalogue/one-piece/scan/vf/",
  "phenix-scans": "https://phenix-scans.co/manga/revenge-of-the-iron-blooded-sword-hound",
  "raijin-scans": "https://raijin-scans.fr/manga/revenge-of-the-iron-blooded-sword-hound/166/",
  "poseidon-scans": "https://poseidon-scans.net/serie/infinite-affixes-magician",
};

export type SmokeResult = { source: ResolvedSource; ok: boolean; count: number; title: string; error?: string };

// Verify each source still resolves a chapter list from its example URL.
export async function runSourceSmokeTest(): Promise<SmokeResult[]> {
  const entries = Object.entries(SOURCE_EXAMPLES) as [ResolvedSource, string][];
  return Promise.all(
    entries.map(async ([source, url]) => {
      try {
        const detected = await detectBySource(url, source);
        return {
          source,
          ok: !!detected && detected.count > 0,
          count: detected?.count ?? 0,
          title: detected?.title ?? "",
        };
      } catch (e) {
        return { source, ok: false, count: 0, title: "", error: (e as Error).message };
      }
    }),
  );
}

export async function getChapterRange(title: string, source: ResolvedSource, start: number, end: number) {
  if (source === "phenix-scans") {
    let resolved: { mangaId: string; chapters: PhenixChapter[] } | null = null;
    for (const slug of phenixSlugCandidates(title)) {
      resolved = await fetchPhenixChapters(slug);
      if (resolved && resolved.chapters.length > 0) break;
    }
    const byNumber = new Map<number, string>((resolved?.chapters ?? []).map((c) => [Math.floor(Number(c.number) || 0), c.id]));
    const chapters = await Promise.all(
      Array.from({ length: end - start + 1 }, (_, i) => start + i).map(async (chap) => {
        const id = byNumber.get(chap);
        const urls = id ? await fetchPhenixChapterImages(id) : [];
        return { chapter: chap, urls };
      }),
    );
    return { chapters, source, title };
  }

  if (source === "poseidon-scans") {
    let slug = title;
    for (const candidate of poseidonSlugCandidates(title)) {
      const nums = await fetchPoseidonChapterNumbers(candidate);
      if (nums.length > 0) {
        slug = candidate;
        break;
      }
    }
    const chapters = await Promise.all(
      Array.from({ length: end - start + 1 }, (_, i) => start + i).map(async (chap) => {
        const urls = await fetchPoseidonChapterImages(slug, chap);
        return { chapter: chap, urls };
      }),
    );
    return { chapters, source, title: slug };
  }


  const chapters = await Promise.all(
    Array.from({ length: end - start + 1 }, (_, i) => start + i).map(async (chap) => {
      if (source === "raijin-scans") {
        const result = await fetchRaijinChapter(title, chap);
        return { chapter: chap, urls: result.urls };
      }

      const pages = await lastIndex((p) => headOk(animeSamaPageUrl(title, chap, p)));
      return {
        chapter: chap,
        urls: Array.from({ length: pages }, (_, p) => animeSamaPageUrl(title, chap, p + 1)),
      };
    }),
  );
  return { chapters, source, title };
}