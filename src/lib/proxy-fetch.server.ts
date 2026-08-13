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
