const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

/** Récupère du JSON via Firecrawl (contourne le blocage Cloudflare des workers). */
async function firecrawlJson<T>(url: string): Promise<T | null> {
  const key = process.env["FIRECRAWL_API_KEY"];
  if (!key) return null;
  try {
    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url, formats: ["rawHtml"], onlyMainContent: false }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { rawHtml?: string } };
    const raw = body.data?.rawHtml;
    if (!raw) return null;
    const start = raw.search(/[[{]/);
    if (start < 0) return null;
    return JSON.parse(raw.slice(start)) as T;
  } catch {
    return null;
  }
}

/**
 * JSON depuis une source protégée : tentative directe puis repli via Firecrawl.
 * Renvoie null si tout échoue.
 */
export async function resilientJson<T>(
  url: string,
  extraHeaders: Record<string, string> = {},
): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        Accept: "application/json, text/plain, */*",
        Referer: "https://phenix-scans.co/",
        ...extraHeaders,
      },
    });
    if (res.ok) return (await res.json()) as T;
  } catch {
    /* repli */
  }
  return firecrawlJson<T>(url);
}

/**
 * HTML rendu (JS exécuté) via Firecrawl, avec un script optionnel exécuté
 * avant la capture (ex: changer de chapitre dans un lecteur dynamique).
 */
export async function firecrawlRenderedHtml(url: string, script?: string): Promise<string> {
  const key = process.env["FIRECRAWL_API_KEY"];
  if (!key) return "";
  const actions = script
    ? [
        { type: "executeJavascript", script },
        { type: "wait", milliseconds: 5000 },
      ]
    : undefined;
  const body = JSON.stringify({
    url,
    formats: ["html"],
    onlyMainContent: false,
    waitFor: 2500,
    ...(actions ? { actions } : {}),
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body,
      });
      if (res.status === 429 && attempt === 0) {
        await res.body?.cancel();
        await new Promise((r) => setTimeout(r, 12000));
        continue;
      }
      if (!res.ok) return "";
      const b = (await res.json()) as { data?: { html?: string } };
      return b.data?.html ?? "";
    } catch {
      return "";
    }
  }
  return "";
}

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
};

function looksBlocked(html: string) {
  return html.length < 500 || /cf-chl|Just a moment|Attention Required/i.test(html);
}

/**
 * HTML d'une page protégée, en cascade :
 * 1) fetch direct, 2) lecteur public r.jina.ai (gratuit), 3) proxy AllOrigins, 4) Firecrawl.
 */
export async function resilientHtml(url: string): Promise<string> {
  const attempts: Array<() => Promise<string>> = [
    async () => {
      const r = await fetch(url, { headers: BROWSER_HEADERS });
      return r.ok ? r.text() : "";
    },
    async () => {
      const r = await fetch(`https://r.jina.ai/${url}`, {
        headers: { "X-Return-Format": "html", Accept: "text/html" },
      });
      return r.ok ? r.text() : "";
    },
    async () => {
      const r = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`);
      return r.ok ? r.text() : "";
    },
    async () => {
      const key = process.env["FIRECRAWL_API_KEY"];
      if (!key) return "";
      const r = await fetch("https://api.firecrawl.dev/v2/scrape", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ url, formats: ["html"] }),
      });
      if (!r.ok) return "";
      const b = (await r.json()) as { data?: { html?: string }; html?: string };
      return b.data?.html ?? b.html ?? "";
    },
  ];
  for (const attempt of attempts) {
    try {
      // A stalled proxy must not hang the whole import: give up after 20 s.
      const html = await Promise.race([
        attempt(),
        new Promise<string>((resolve) => setTimeout(() => resolve(""), 20_000)),
      ]);
      if (html && !looksBlocked(html)) return html;
    } catch {
      /* essai suivant */
    }
  }
  return "";
}
