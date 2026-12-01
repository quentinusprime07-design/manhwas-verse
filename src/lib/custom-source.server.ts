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
  const path = new URL(clean).pathname;
  const slug = path.split("/").filter(Boolean).pop() ?? "";
  const ajaxHeaders = {
    "User-Agent": UA,
    "X-Requested-With": "XMLHttpRequest",
    Referer: clean,
    "Content-Type": "application/x-www-form-urlencoded",
  };

  const extract = (h: string) => {
    const set = new Set<string>();
    for (const m of h.matchAll(/(?:href|data-href|value)=["']([^"'#\s]+)["']/gi)) {
      let href = m[1]!.replace(/\\\//g, "/");
      try {
        href = new URL(href, base).href;
      } catch {
        continue;
      }
      if (new URL(href).host !== new URL(base).host) continue;
      const p = new URL(href).pathname;
      if (/\/(feed|page|comment|tag|genre|author|wp-)/i.test(p)) continue;
      const rest = p.startsWith(path) ? p.slice(path.length) : "";
      const isChild = rest.length > 0 && /(chap|ch[-_.]?\d|episode|ep[-_]?\d|\d)/i.test(rest);
      // Autre format : /lecture/<slug>-chapitre-12/ ou /<slug>/chapitre-12
      const isOther =
        !!slug && p.includes(slug) && p !== path && /(chapitre|chapter|chap|episode|ch)[-_ ]?\d/i.test(p);
      if (isChild || isOther) set.add(href.replace(/\?.*$/, "").replace(/\/?$/, "/"));
    }
    return set;
  };

  const found = new Set<string>();
  const add = (h: string) => extract(h).forEach((u) => found.add(u));

  // 1) Page de la série (toujours analysée)
  let page = "";
  try {
    page = await getHtml(clean);
    add(page);
  } catch {
    /* ignore */
  }

  // 2) Madara : liste AJAX
  if (!found.size) {
    try {
      const res = await fetch(`${clean}ajax/chapters/`, { method: "POST", headers: ajaxHeaders });
      if (res.ok) add(await res.text());
    } catch {
      /* ignore */
    }
  }

  // 3) Madara ancien : admin-ajax.php avec l'identifiant du manga
  if (!found.size && page) {
    const id =
      page.match(/data-(?:id|post|manga-id)=["'](\d+)["']/i)?.[1] ??
      page.match(/["']manga_id["']\s*:\s*["']?(\d+)/i)?.[1] ??
      page.match(/postid-(\d+)/i)?.[1];
    if (id) {
      try {
        const res = await fetch(`${base}/wp-admin/admin-ajax.php`, {
          method: "POST",
          headers: ajaxHeaders,
          body: `action=manga_get_chapters&manga=${id}`,
        });
        if (res.ok) add(await res.text());
      } catch {
        /* ignore */
      }
    }
  }

  // 4) Dernier recours : deviner les chapitres en testant /chapitre-1/
  if (!found.size) {
    for (const word of ["chapitre", "chapter", "ch"]) {
      try {
        const res = await fetch(`${clean}${word}-1/`, { method: "HEAD", headers: { "User-Agent": UA } });
        if (res.ok) {
          found.add(`${clean}${word}-1/`);
          break;
        }
      } catch {
        /* ignore */
      }
    }
  }
  // 5) Sites Next.js : la liste complète est dans les données sérialisées
  if (page) {
    const tpl = Array.from(found).find((u) => /\/(chapter|chapitre)\/\d+(?:\.\d+)?\/$/.test(u));
    if (tpl) {
      const nums = new Set<string>();
      for (const m of page.matchAll(/\\?"id\\?":\\?"[^"\\]+\\?",\\?"number\\?":(\d+(?:\.\d+)?)/g)) nums.add(m[1]!);
      for (const n of nums) found.add(tpl.replace(/\d+(?:\.\d+)?\/$/, `${n}/`));
    }
  }
  const set = found;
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
  // Sites Next.js : images servies par /api/chapters/<slug>/<id>/image/<n>
  const api = new Set<string>();
  for (const m of html.matchAll(/(?:https?:\/\/[^"'\s\\]+)?\/api\/chapters\/[^"'\s\\?]+\/image\/\d+\.\w+/g))
    api.add(new URL(m[0], base).href);
  if (api.size) {
    const n = (u: string) => Number(u.match(/\/image\/(\d+)/)?.[1] ?? 0);
    return Array.from(api).sort((a, b) => n(a) - n(b));
  }
  const tags = Array.from(html.matchAll(/<img[^>]*>/gi)).map((m) => m[0]);
  const madara = tags.filter((t) => /wp-manga-chapter-img/i.test(t));
  const zoneStart = html.search(/<div[^>]+class=["'][^"']*reading-content/i);
  const zoneTags =
    zoneStart >= 0 ? Array.from(html.slice(zoneStart).matchAll(/<img[^>]*>/gi)).map((m) => m[0]) : tags;
  const BAD = /data:image|logo|avatar|icon|banner|gravatar|emoji|favicon|placeholder|loading|spinner|\.svg|\/api\/covers\/|%2Fapi%2Fcovers|_next\/image/i;
  const push = (out: string[], src: string, strict: boolean) => {
    src = src.trim().replace(/\\\//g, "/").replace(/&amp;/g, "&");
    if (!src || BAD.test(src)) return;
    if (strict && !/\.(jpe?g|png|webp|avif|gif)(\?|#|$)/i.test(src)) return;
    try {
      const abs = new URL(src, base).href;
      if (/^https?:/.test(abs) && !out.includes(abs)) out.push(abs);
    } catch {}
  };
  const extract = (tag: string) => {
    const m =
      tag.match(/data-(?:lazy-|original-|cfsrc|url|img|src)[a-z-]*=["']([^"']+)["']/i) ??
      tag.match(/data-srcset=["']([^"'\s]+)/i) ??
      tag.match(/\ssrcset=["']([^"'\s]+)/i) ??
      tag.match(/\ssrc=["']([^"']+)["']/i);
    return m?.[1] ?? "";
  };
  // 1) balises <img> (madara ou zone de lecture), extension tolérante
  let out: string[] = [];
  for (const tag of madara.length ? madara : zoneTags) push(out, extract(tag), false);
  if (out.length >= 3) return out;
  // 2) toutes les <img> avec extension d'image
  out = [];
  for (const tag of tags) push(out, extract(tag), true);
  if (out.length >= 3) return out;
  // 3) URLs d'images dans les scripts (tableaux JS / JSON)
  const js: string[] = [];
  for (const m of html.matchAll(/["'](https?:\\?\/\\?\/[^"'\s]+?\.(?:jpe?g|png|webp|avif|gif)(?:\?[^"'\s]*)?)["']/gi))
    push(js, m[1]!, true);
  return js.length > out.length ? js : out;
}
