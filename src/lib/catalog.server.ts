const PHENIX_API = "https://api.phenix-scans.co";
const POSEIDON_BASE = "https://poseidon-scans.net";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

export type CatalogSource = "phenix-scans" | "poseidon-scans";

export type CatalogEntry = {
  source: CatalogSource;
  title: string;
  slug: string;
  cover: string;
  url: string;
  genres: string[];
};

/** Exécute des tâches avec une concurrence limitée. */
async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]!);
    }
  });
  await Promise.all(workers);
  return out;
}

/** Cache mémoire des genres pour éviter de re-solliciter la source. */
const genreCache = new Map<string, string[]>();

/** Genres d'un titre Phenix (uniquement dispo sur la fiche détaillée). */
async function phenixGenres(slug: string): Promise<string[]> {
  const hit = genreCache.get(slug);
  if (hit) return hit;
  try {
    const res = await fetch(`${PHENIX_API}/api/front/manga/${slug}`, {
      headers: { "User-Agent": UA, Accept: "application/json", Referer: "https://phenix-scans.co/" },
    });
    if (!res.ok) return [];
    const body = (await res.json()) as { manga?: { genres?: Array<{ name?: string }> } };
    const list = (body.manga?.genres ?? []).map((g) => g.name ?? "").filter(Boolean);
    genreCache.set(slug, list);
    return list;
  } catch {
    return [];
  }
}

/** Catalogue Phenix : API JSON publique et paginée. */
async function listPhenix(page: number, search: string) {
  const params = new URLSearchParams({ page: String(page), limit: "48" });
  if (search) params.set("search", search);
  let res: Response | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      res = await fetch(`${PHENIX_API}/api/front/manga?${params}`, {
        headers: {
          "User-Agent": UA,
          Accept: "application/json, text/plain, */*",
          Referer: "https://phenix-scans.co/",
        },
      });
      if (res.ok) break;
    } catch {
      res = null;
    }
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
  if (!res?.ok)
    throw new Error(
      `Catalogue Phenix indisponible${res ? ` (HTTP ${res.status})` : " (réseau)"} — réessayez dans un instant`,
    );
  const body = (await res.json()) as {
    mangas?: Array<{ title: string; slug: string; coverImage?: string }>;
    pagination?: { currentPage?: number; totalPages?: number };
  };
  const list = body.mangas ?? [];
  const genresBySlug = await pool(list, 4, (m) => phenixGenres(m.slug));
  const entries: CatalogEntry[] = list.map((m, i) => ({
    source: "phenix-scans" as const,
    title: m.title,
    slug: m.slug,
    cover: m.coverImage ? `${PHENIX_API}/${m.coverImage.replace(/^\/+/, "")}` : "",
    url: `https://phenix-scans.co/manga/${m.slug}`,
    genres: genresBySlug[i] ?? [],
  }));
  return { entries, totalPages: body.pagination?.totalPages ?? 1 };
}

async function firecrawlHtml(url: string): Promise<string> {
  const key = process.env["FIRECRAWL_API_KEY"];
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

function titleFromSlug(slug: string) {
  return slug
    .split("-")
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/** Catalogue Poseidon : page /series scrapée via Firecrawl (Cloudflare). */
async function listPoseidon(page: number, search: string) {
  const html = await firecrawlHtml(`${POSEIDON_BASE}/series${page > 1 ? `?page=${page}` : ""}`);
  const slugs = Array.from(
    new Set(Array.from(html.matchAll(/\/serie\/([a-z0-9-]+)"/gi)).map((m) => m[1]!)),
  );
  const nq = search.toLowerCase();
  const entries: CatalogEntry[] = slugs
    .filter((s) => !nq || s.includes(nq.replace(/\s+/g, "-")))
    .map((slug) => ({
      source: "poseidon-scans" as const,
      title: titleFromSlug(slug),
      slug,
      cover: `${POSEIDON_BASE}/api/covers/${slug}.webp`,
      url: `${POSEIDON_BASE}/serie/${slug}`,
      genres: [],
    }));
  return { entries, totalPages: entries.length ? page + 1 : page };
}

export async function listCatalog(source: CatalogSource, page: number, search: string) {
  return source === "phenix-scans" ? listPhenix(page, search) : listPoseidon(page, search);
}
