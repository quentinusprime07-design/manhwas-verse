import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const ANIME_SAMA_BASE = "https://anime-sama.to/s2/scans";
const RAIJIN_BASE = "https://raijin-scans.fr";
const PHENIX_API = "https://api.phenix-scans.co";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

// Realistic browser headers. When these server functions run on the Cloudflare
// Worker runtime (preview/published), bare fetch subrequests to Cloudflare-
// protected hosts like anime-sama get bot-challenged and return 403/HTML. Sending
// a full browser fingerprint (UA + Accept + Referer + Sec-Fetch-*) lets the image
// requests through the same way a real browser tab would.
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

const importSourceSchema = z.enum(["auto", "anime-sama", "raijin-scans", "phenix-scans"]);
type ImportSource = z.infer<typeof importSourceSchema>;
type ResolvedSource = Exclude<ImportSource, "auto">;
type DetectedImport = { count: number; source: ResolvedSource; title: string };

async function assertAdmin(userId: string) {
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

function animeSamaPageUrl(title: string, chapter: number, page: number) {
  return `${ANIME_SAMA_BASE}/${encodeURIComponent(title)}/${chapter}/${page}.jpg`;
}

async function headOk(url: string): Promise<boolean> {
  // Use a ranged GET rather than HEAD: HEAD is frequently blocked by CDN/bot
  // rules while a tiny ranged GET behaves like a normal image request. We only
  // need the first byte to confirm the image exists.
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { ...imageHeaders(`${ANIME_SAMA_BASE}/`), Range: "bytes=0-0" },
    });
    if (!(res.status === 200 || res.status === 206)) {
      // Drain the body so the connection can be reused/closed cleanly.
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

function uniq(values: string[]) {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));
}

function toTitleCase(value: string) {
  return value
    .toLowerCase()
    .replace(/\b[\p{L}\p{N}]/gu, (char) => char.toUpperCase());
}

function animeSamaTitleCandidates(input: string) {
  const spaced = input.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return uniq([input, spaced, toTitleCase(input), toTitleCase(spaced)]);
}

async function detectAnimeSama(title: string): Promise<DetectedImport | null> {
  for (const candidate of animeSamaTitleCandidates(title)) {
    const count = await lastIndex((n) => headOk(animeSamaPageUrl(candidate, n, 1)));
    if (count > 0) return { count, source: "anime-sama", title: candidate };
  }
  return null;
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

function raijinSlugCandidates(input: string) {
  const fromUrl = input.match(/raijin-scans\.fr\/manga\/([^/?#]+)/i)?.[1];
  return uniq([fromUrl ?? "", input, slugifySourceTitle(input), slugifySourceTitle(input.replace(/[-_]+/g, " "))]);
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

// ---- Phenix Scans (phenix-scans.co) ----
// Phenix exposes a clean JSON API on api.phenix-scans.co that is NOT behind the
// Cloudflare bot-wall (unlike the main site), so plain fetch works:
//   /api/manga/{slug}                 -> manga info (contains internal id)
//   /api/manga/{mangaId}/chapters     -> [{ id, number }]
//   /api/chapter/{chapterId}          -> { images: ["uploads/.../1.webp", ...] }
type PhenixChapter = { id: string; number: number };

function phenixSlugCandidates(input: string) {
  const fromUrl = input.match(/phenix-scans\.[a-z]+\/manga\/([^/?#]+)/i)?.[1];
  return uniq([fromUrl ?? "", input, slugifySourceTitle(input), slugifySourceTitle(input.replace(/[-_]+/g, " "))]);
}

async function phenixJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${PHENIX_API}${path}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { success?: boolean; data?: T };
    if (body.success === false) return null;
    return (body.data ?? null) as T | null;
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
      const count = result.chapters.reduce((max, c) => Math.max(max, c.number), 0);
      return { count, source: "phenix-scans", title: slug };
    }
  }
  return null;
}

async function detectImportSource(title: string, source: ImportSource): Promise<DetectedImport | null> {
  if (source === "anime-sama") return detectAnimeSama(title);
  if (source === "raijin-scans") return detectRaijin(title);
  if (source === "phenix-scans") return detectPhenix(title);
  return (await detectAnimeSama(title)) ?? (await detectPhenix(title)) ?? (await detectRaijin(title));
}


// Largest n >= 1 with probe(n) === true (assumes contiguous 1..N). 0 if none.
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

const titleSchema = z.object({
  title: z.string().trim().min(1).max(300),
  source: importSourceSchema.default("auto"),
});

// Detect total number of chapters available from the configured scan sources.
export const detectChapterCount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => titleSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const detected = await detectImportSource(data.title, data.source);
    if (!detected) {
      return {
        count: 0,
        source: null,
        title: data.title,
        error: `Aucun scan trouvé pour « ${data.title} » sur Anime-Sama, Phenix Scans ou Raijin Scans`,
      };
    }
    return { ...detected, error: null };
  });

const rangeSchema = z.object({
  title: z.string().trim().min(1).max(300),
  source: importSourceSchema.default("auto"),
  start: z.number().int().min(1).max(100000),
  end: z.number().int().min(1).max(100000),
});

// Probe a range of chapters [start, end] and build their page URLs.
export const probeChapterRange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => rangeSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { start, end } = data;
    if (end < start || end - start > 30) throw new Error("Plage invalide (max 30 chapitres)");

    const detected = data.source === "auto" ? await detectImportSource(data.title, data.source) : null;
    const source = detected?.source ?? (data.source === "auto" ? "anime-sama" : data.source);
    const title = detected?.title ?? data.title;

    // Phenix: resolve the chapter number -> chapterId map once, then fetch pages.
    if (source === "phenix-scans") {
      let resolved: { mangaId: string; chapters: PhenixChapter[] } | null = null;
      for (const slug of phenixSlugCandidates(title)) {
        resolved = await fetchPhenixChapters(slug);
        if (resolved && resolved.chapters.length > 0) break;
      }
      const byNumber = new Map<number, string>((resolved?.chapters ?? []).map((c) => [c.number, c.id]));
      const chapters = await Promise.all(
        Array.from({ length: end - start + 1 }, (_, i) => start + i).map(async (chap) => {
          const id = byNumber.get(chap);
          const urls = id ? await fetchPhenixChapterImages(id) : [];
          return { chapter: chap, urls };
        }),
      );
      return { chapters, source, title };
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
  });
