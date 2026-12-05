import { customPages } from "./custom-source.server";
import { firecrawlRenderedHtml, resilientHtml, resilientJson } from "./proxy-fetch.server";

const ANIME_SAMA_BASE = "https://anime-sama.to/s2/scans";
const RAIJIN_BASE = "https://raijin-scans.fr";
const PHENIX_API = "https://api.phenix-scans.co";
const POSEIDON_BASE = "https://poseidon-scans.net";
const ORTEGA_BASE = "https://ortegascans.fr";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

export type ImportSource = "auto" | "anime-sama" | "raijin-scans" | "phenix-scans" | "poseidon-scans" | "ortega-scans";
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


function slugifySourceTitle(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function animeSamaPageUrl(title: string, chapter: number, page: number) {
  return `${ANIME_SAMA_BASE}/${encodeURIComponent(title)}/${chapter}/${page}.jpg`;
}

// --- Anime-Sama -----------------------------------------------------------
// Le site bloque les requêtes directes (Cloudflare 403), y compris sur les
// images. On passe donc par Firecrawl avec rendu JS : la page catalogue
// contient la liste des chapitres (<option>Chapitre N</option>) et, après
// sélection d'un chapitre, les URLs des pages /s2/scans/<titre>/<ch>/<p>.jpg.

function animeSamaSlugCandidates(input: string) {
  const url = firstUrl(input) || input;
  const fromCatalogue = url.match(/anime-sama\.[^/]+\/catalogue\/([^/?#]+)/i)?.[1];
  const fromScans = url.match(/anime-sama\.[^/]+\/s2\/scans\/([^/?#]+)/i)?.[1];
  return uniq([
    fromCatalogue ? decodePathPart(fromCatalogue) : "",
    fromScans ? slugifySourceTitle(decodePathPart(fromScans)) : "",
    slugifySourceTitle(input),
    slugifySourceTitle(input.replace(/[-_]+/g, " ")),
  ]);
}

function animeSamaCatalogueUrl(slug: string) {
  return `https://anime-sama.to/catalogue/${encodeURIComponent(slug)}/scan/vf/`;
}

function fetchAnimeSamaCatalogue(slug: string, chapterIndex?: number): Promise<string> {
  const script =
    chapterIndex == null
      ? undefined
      : `const s=document.querySelector("#selectChapitres"); s.selectedIndex=${chapterIndex}; s.dispatchEvent(new Event("change"));`;
  return firecrawlRenderedHtml(animeSamaCatalogueUrl(slug), script);
}

function parseAnimeSamaChapterCount(html: string): number {
  let max = 0;
  for (const m of html.matchAll(/<option[^>]*>\s*Chapitre\s+(\d+(?:\.\d+)?)\s*<\/option>/gi)) {
    max = Math.max(max, Math.floor(Number(m[1])));
  }
  return max;
}

function parseAnimeSamaPages(html: string): Array<{ title: string; chapter: number; page: number }> {
  const out: Array<{ title: string; chapter: number; page: number }> = [];
  for (const m of html.matchAll(/\/s2\/scans\/([^"\s/]+)\/(\d+)\/(\d+)\.jpg/gi)) {
    out.push({ title: decodePathPart(m[1]), chapter: Number(m[2]), page: Number(m[3]) });
  }
  return out;
}

// detected.title encode "slug|titreScan" pour retrouver les deux ensuite.
async function detectAnimeSama(title: string): Promise<DetectedImport | null> {
  for (const slug of animeSamaSlugCandidates(title)) {
    const html = await fetchAnimeSamaCatalogue(slug);
    if (!html) continue;
    const count = parseAnimeSamaChapterCount(html);
    if (count > 0) {
      const scanTitle = parseAnimeSamaPages(html)[0]?.title ?? slug;
      return { count, source: "anime-sama", title: `${slug}|${scanTitle}` };
    }
  }
  return null;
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
  const body = await resilientJson<{ success?: boolean; data?: T } | T>(`${PHENIX_API}${path}`, {
    Origin: "https://phenix-scans.co",
  });
  if (!body) return null;
  if (typeof body === "object" && "success" in body && body.success === false) return null;
  if (typeof body === "object" && "data" in body) return (body.data ?? null) as T | null;
  return body as T;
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
  const html = await resilientHtml(url);
  return Array.from(html.matchAll(/href="([^"]+)"/gi)).map((m) => m[1]!);
}

async function firecrawlScrapeHtml(url: string): Promise<string> {
  return resilientHtml(url);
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

/** Chapter numbers from the serialized Next.js data (the visible HTML only lists ~50 links). */
export function parsePoseidonChapterNumbers(html: string, slug: string): number[] {
  const nums = new Set<number>();
  const flat = html.replace(/\\"/g, '"');
  for (const m of flat.matchAll(/"id":"[a-z0-9]{20,}","number":(\d+(?:\.\d+)?)/gi)) nums.add(Number(m[1]));
  const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const m of flat.matchAll(new RegExp(`/serie/${escaped}/chapter/(\\d+(?:\\.\\d+)?)`, "gi"))) nums.add(Number(m[1]));
  return Array.from(nums).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
}

async function fetchPoseidonChapterNumbers(slug: string): Promise<number[]> {
  const html = await firecrawlScrapeHtml(`${POSEIDON_BASE}/serie/${encodeURIComponent(slug)}`);
  return html ? parsePoseidonChapterNumbers(html, slug) : [];
}

/**
 * Reading pages of one chapter, in reading order. The page also preloads
 * images (out of order) and links to neighbouring chapters, so we read the
 * ordered "images" list, then the JSON-LD positions, then the <img> tags.
 */
export function parsePoseidonChapterImages(html: string, slug: string): string[] {
  const flat = html.replace(/\\"/g, '"').replace(/&amp;/g, "&");
  const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const path = `/api/chapters/${escaped}/[a-z0-9]+/[a-f0-9-]{36}`;
  const pick = (re: RegExp, urlIdx: number, posIdx: number) => {
    const out: Array<{ url: string; pos: number }> = [];
    for (const m of flat.matchAll(re)) out.push({ url: m[urlIdx]!, pos: Number(m[posIdx]) });
    const seen = new Set<string>();
    return out
      .sort((a, b) => a.pos - b.pos)
      .map((x) => x.url)
      .filter((u) => (seen.has(u) ? false : (seen.add(u), true)));
  };
  let urls = pick(new RegExp(`"originalUrl":"(?:https?://[^/"]+)?(${path})","order":(\\d+)`, "gi"), 1, 2);
  if (!urls.length) urls = pick(new RegExp(`"url":"(?:https?://[^/"]+)?(${path})","position":(\\d+)`, "gi"), 1, 2);
  if (!urls.length) urls = pick(new RegExp(`<img[^>]+src="(?:https?://[^/"]+)?(${path})"[^>]*alt="Chapter Image (\\d+)"`, "gi"), 1, 2);
  if (!urls.length) {
    // Last resort: keep only the chapter id that appears most often.
    const all = flat.match(new RegExp(path, "gi")) ?? [];
    const counts = new Map<string, number>();
    for (const u of all) counts.set(u.split("/")[4]!, (counts.get(u.split("/")[4]!) ?? 0) + 1);
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    urls = uniq(all.filter((u) => u.split("/")[4] === best));
  }
  return urls.map((u) => `${POSEIDON_BASE}${u}`);
}

async function fetchPoseidonChapterImages(slug: string, chapter: number): Promise<string[]> {
  const html = await firecrawlScrapeHtml(`${POSEIDON_BASE}/serie/${encodeURIComponent(slug)}/chapter/${chapter}`);
  return html ? parsePoseidonChapterImages(html, slug) : [];
}

async function detectPoseidon(title: string): Promise<DetectedImport | null> {
  for (const slug of poseidonSlugCandidates(title)) {
    const nums = await fetchPoseidonChapterNumbers(slug);
    if (nums.length > 0) return { count: Math.floor(Math.max(...nums)), source: "poseidon-scans", title: slug };
  }
  return null;
}

function ortegaSlugCandidates(input: string) {
  const url = firstUrl(input) || input;
  const fromUrl = url.match(/ortegas?cans?\.[a-z.]+\/serie\/([^/?#]+)/i)?.[1];
  return uniq([fromUrl ? decodePathPart(fromUrl) : "", slugifySourceTitle(input), slugifySourceTitle(input.replace(/[-_]+/g, " "))]);
}

async function fetchOrtegaChapterNumbers(slug: string): Promise<number[]> {
  if (!slug) return [];
  try {
    const html = await resilientHtml(`${ORTEGA_BASE}/serie/${encodeURIComponent(slug)}`);
    const nums = new Set<number>();
    for (const m of html.matchAll(/\\?"id\\?":\\?"[^"\\]+\\?",\\?"number\\?":(\d+(?:\.\d+)?)/g)) nums.add(Number(m[1]));
    return [...nums].sort((a, b) => a - b);
  } catch {
    return [];
  }
}

async function fetchOrtegaChapterImages(slug: string, chapter: number): Promise<string[]> {
  try {
    const pages = await customPages(`${ORTEGA_BASE}/serie/${slug}/chapter/${chapter}`);
    return pages.filter((u) => /\/api\/chapters\/[^/]+\/[^/]+\/image\/\d+/.test(u) && u.includes(`/${slug}/`));
  } catch {
    return [];
  }
}

async function detectOrtega(title: string): Promise<DetectedImport | null> {
  for (const slug of ortegaSlugCandidates(title)) {
    const nums = await fetchOrtegaChapterNumbers(slug);
    if (nums.length > 0) return { count: Math.floor(Math.max(...nums)), source: "ortega-scans", title: slug };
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
  if (/ortegas?cans?\.[a-z.]+/i.test(url)) return "ortega-scans";
  return null;
}

function detectBySource(title: string, source: ResolvedSource): Promise<DetectedImport | null> {
  if (source === "anime-sama") return detectAnimeSama(title);
  if (source === "raijin-scans") return detectRaijin(title);
  if (source === "poseidon-scans") return detectPoseidon(title);
  if (source === "ortega-scans") return detectOrtega(title);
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
    (await detectOrtega(title)) ??
    (await detectRaijin(title))
  );
}

// Example reading URLs used by the automated smoke test after each deploy.
export const SOURCE_EXAMPLES: Record<ResolvedSource, string> = {
  "anime-sama": "https://anime-sama.to/catalogue/one-piece/scan/vf/",
  "phenix-scans": "https://phenix-scans.co/manga/revenge-of-the-iron-blooded-sword-hound",
  "raijin-scans": "https://raijin-scans.fr/manga/revenge-of-the-iron-blooded-sword-hound/166/",
  "poseidon-scans": "https://poseidon-scans.net/serie/infinite-affixes-magician",
  "ortega-scans": "https://ortegascans.fr/serie/secret-class",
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

  if (source === "ortega-scans") {
    let slug = title;
    for (const c of ortegaSlugCandidates(title)) {
      if ((await fetchOrtegaChapterNumbers(c)).length > 0) { slug = c; break; }
    }
    const chapters = await Promise.all(
      Array.from({ length: end - start + 1 }, (_, i) => start + i).map(async (chap) => ({
        chapter: chap,
        urls: await fetchOrtegaChapterImages(slug, chap),
      })),
    );
    return { chapters, source, title: slug };
  }

  if (source === "anime-sama") {
    // title vient de detectAnimeSama au format "slug|titreScan"
    const [slug, scanTitle0] = title.includes("|") ? title.split("|") : [slugifySourceTitle(title), ""];
    let scanTitle = scanTitle0;
    const chapters: Array<{ chapter: number; urls: string[] }> = [];
    for (let chap = start; chap <= end; chap++) {
      try {
        const html = await fetchAnimeSamaCatalogue(slug, chap - 1);
        const pages = parseAnimeSamaPages(html)
          .filter((p) => p.chapter === chap)
          .sort((a, b) => a.page - b.page);
        if (pages.length) scanTitle = pages[0]!.title;
        chapters.push({
          chapter: chap,
          urls: pages.map((p) => animeSamaPageUrl(scanTitle, chap, p.page)),
        });
      } catch {
        chapters.push({ chapter: chap, urls: [] });
      }
    }
    return { chapters, source, title: slug };
  }

  const chapters = await Promise.all(
    Array.from({ length: end - start + 1 }, (_, i) => start + i).map(async (chap) => {
      const result = await fetchRaijinChapter(title, chap);
      return { chapter: chap, urls: result.urls };
    }),
  );
  return { chapters, source, title };
}