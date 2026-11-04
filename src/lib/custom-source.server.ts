import { resilientHtml } from "./proxy-fetch.server";

/**
 * Connecteur générique pour les sites de scans ajoutés par l'admin.
 * Conçu pour le thème WordPress « Madara » (très répandu), avec des
 * heuristiques de secours pour d'autres sites simples.
 */

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

export type CustomEntry = { title: string; slug: string; cover: string; url: string };

const SERIES_SEG = "(?:manga|manhwa|manhua|series|serie|comic|comics|webtoon|webtoons|title)";

export function normalizeBase(input: string) {
  const u = new URL(input.trim().startsWith("http") ? input.trim() : `https://${input.trim()}`);
  return `${u.protocol}//${u.host}`;
}

async function getHtml(url: string): Promise<string> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,*/*" } });
    if (res.ok) {
      const t = await res.text();
      if (t.length > 500 && !/cf-chl|challenge-platform/i.test(t)) return t;
    }
  } catch {
    /* repli */
  }
  return resilientHtml(url);
}

const decode = (s: string) =>
  s
    .replace(/&#0?39;|&#8217;|&rsquo;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#8211;/g, "–")
    .replace(/<[^>]+>/g, "")
    .trim();

const titleFromSlug = (slug: string) =>
  slug
    .split("-")
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(" ");

function imgSrc(tag: string) {
  const m =
    tag.match(/data-(?:lazy-)?src=["']([^"']+)["']/i) ??
    tag.match(/data-srcset=["']([^"'\s]+)/i) ??
    tag.match(/\ssrc=["']([^"']+)["']/i);
  return m?.[1]?.trim() ?? "";
}

/** Extrait les séries d'une page HTML : liens /manga/<slug>/ + image proche. */
export function parseSeries(html: string, base: string): CustomEntry[] {
  const host = new URL(base).host.replace(/^www\./, "");
  const re = new RegExp(
    `<a[^>]+href=["'](https?://(?:www\\.)?${host.replace(/\./g, "\\.")})?/${SERIES_SEG}/([a-z0-9%_-]+)/?["'][^>]*>([\\s\\S]{0,1500}?)</a>`,
    "gi",
  );
  const map = new Map<string, CustomEntry>();
  for (const m of html.matchAll(re)) {
    const slug = m[2]!;
    const seg = m[0].match(new RegExp(`/(${SERIES_SEG})/`, "i"))?.[1] ?? "manga";
    const inner = m[3] ?? "";
    const img = inner.match(/<img[^>]*>/i)?.[0];
    const titleAttr = m[0].match(/title=["']([^"']+)["']/i)?.[1];
    const text = decode(inner);
    const prev = map.get(slug);
    const entry: CustomEntry = prev ?? {
      slug,
      title: "",
      cover: "",
      url: `${base}/${seg}/${slug}/`,
    };
    if (!entry.cover && img) {
      const src = imgSrc(img);
      if (src && !/data:image/.test(src))
        entry.cover = new URL(src, base).href.replace(/-\d{2,4}x\d{2,4}(\.\w+)$/, "$1");
      const alt = img.match(/alt=["']([^"']+)["']/i)?.[1];
      if (!entry.title && alt) entry.title = decode(alt);
    }
    if (titleAttr && (!entry.title || entry.title.length > decode(titleAttr).length)) entry.title = decode(titleAttr);
    if (!entry.title && text && text.length < 150) entry.title = text;
    map.set(slug, entry);
  }
  return Array.from(map.values())
    .filter((e) => !/^(page|feed|genre|genres)$/i.test(e.slug))
    .map((e) => ({ ...e, title: e.title || titleFromSlug(e.slug) }));
}

export async function listCustom(base: string, page: number, search: string) {
  const candidates = search
    ? [`${base}/page/${page}/?s=${encodeURIComponent(search)}&post_type=wp-manga`, `${base}/?s=${encodeURIComponent(search)}`]
    : [
        `${base}/manga/page/${page}/`,
        `${base}/series/page/${page}/`,
        `${base}/page/${page}/?s=&post_type=wp-manga`,
        page === 1 ? `${base}/` : `${base}/page/${page}/`,
      ];
  for (const url of candidates) {
    try {
      const entries = parseSeries(await getHtml(url), base);
      if (entries.length) return { entries, totalPages: page + 1 };
    } catch {
      /* essai suivant */
    }
  }
  return { entries: [] as CustomEntry[], totalPages: page };
}

/** Liste des URLs de chapitres, du plus ancien au plus récent. */
export async function customChapters(seriesUrl: string): Promise<string[]> {
  const base = normalizeBase(seriesUrl);
  const clean = seriesUrl.replace(/\/?$/, "/");
  const htmls: string[] = [];
  // Madara : liste des chapitres chargée via AJAX
  try {
    const res = await fetch(`${clean}ajax/chapters/`, {
      method: "POST",
      headers: { "User-Agent": UA, "X-Requested-With": "XMLHttpRequest", Referer: clean },
    });
    if (res.ok) htmls.push(await res.text());
  } catch {
    /* ignore */
  }
  if (!htmls.some((h) => /chapter|chapitre/i.test(h))) htmls.push(await getHtml(clean));

  const path = new URL(clean).pathname;
  const set = new Set<string>();
  for (const h of htmls) {
    for (const m of h.matchAll(/href=["']([^"'#]+)["']/gi)) {
      let href = m[1]!;
      try {
        href = new URL(href, base).href;
      } catch {
        continue;
      }
      const p = new URL(href).pathname;
      if (p.startsWith(path) && p.length > path.length && /(chap|ch-|episode|\d)/i.test(p.slice(path.length))) {
        if (!/\/(feed|page|comment)/i.test(p)) set.add(href.replace(/\?.*$/, ""));
      }
    }
  }
  const num = (u: string) => {
    const m = u.match(/(\d+(?:[.-]\d+)?)\/?$/) ?? u.match(/(\d+)/g)?.slice(-1);
    return parseFloat(String(Array.isArray(m) ? m[m.length - 1] : m).replace("-", ".")) || 0;
  };
  return Array.from(set).sort((a, b) => num(a) - num(b));
}

/** Images d'un chapitre. */
export async function customPages(chapterUrl: string): Promise<string[]> {
  const base = normalizeBase(chapterUrl);
  const html = await getHtml(chapterUrl);
  const tags = Array.from(html.matchAll(/<img[^>]*>/gi)).map((m) => m[0]);
  const madara = tags.filter((t) => /wp-manga-chapter-img/i.test(t));
  const zoneStart = html.search(/<div[^>]+class=["'][^"']*reading-content/i);
  const zoneTags =
    zoneStart >= 0 ? Array.from(html.slice(zoneStart).matchAll(/<img[^>]*>/gi)).map((m) => m[0]) : tags;
  const out: string[] = [];
  for (const tag of madara.length ? madara : zoneTags) {
    const m = [tag];
    const src = imgSrc(m[0]);
    if (!src || /data:image|logo|avatar|icon|banner|gravatar/i.test(src)) continue;
    if (!/\.(jpe?g|png|webp|avif|gif)(\?|$)/i.test(src)) continue;
    const abs = new URL(src, base).href;
    if (!out.includes(abs)) out.push(abs);
  }
  return out;
}
