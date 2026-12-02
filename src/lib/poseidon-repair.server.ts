import { resilientHtml } from "./proxy-fetch.server";
import { parsePoseidonChapterImages } from "./import-sources.server";

const BASE = "https://poseidon-scans.net";
const CHUNK = 30;

type Chapter = { urls: string[] } & Record<string, unknown>;

/** Map Poseidon chapter ids (as seen in page URLs) to chapter numbers. */
async function chapterNumbers(slug: string) {
  const html = (await resilientHtml(`${BASE}/serie/${encodeURIComponent(slug)}`)).replace(/\\"/g, '"');
  const map = new Map<string, string>();
  for (const m of html.matchAll(/"id":"([a-z0-9]{20,})","number":(\d+(?:\.\d+)?)/g)) map.set(m[1]!, m[2]!);
  return map;
}

/**
 * Put the pages of a slice of one title's Poseidon chapters back in reading
 * order. Pages are only re-ordered (or replaced when the site lists more),
 * never removed when the site cannot be read.
 */
export async function repairPoseidonSlice(id: string, start: number) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row, error } = await supabaseAdmin.from("library").select("chapters").eq("id", id).maybeSingle();
  if (error || !row) throw new Error("Manhwa introuvable");
  const chapters = ((row.chapters as unknown as Chapter[]) ?? []).filter(Boolean);
  const isPoseidon = (c: Chapter) => !!c.urls?.[0]?.includes("poseidon-scans.net/api/chapters/");
  const first = chapters.find(isPoseidon);
  if (!first) return { next: null, total: chapters.length, fixed: 0, failed: 0 };
  const slug = first.urls[0]!.split("/")[5]!;
  const numbers = await chapterNumbers(slug);
  if (numbers.size === 0) return { next: null, total: chapters.length, fixed: 0, failed: chapters.length - start };

  const end = Math.min(chapters.length, start + CHUNK);
  const jobs = Array.from({ length: end - start }, (_, i) => start + i).filter((i) => isPoseidon(chapters[i]!));
  let fixed = 0;
  let failed = 0;
  let cursor = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (cursor < jobs.length) {
        const i = jobs[cursor++]!;
        const current = chapters[i]!;
        const num = numbers.get(current.urls[0]!.split("/")[6]!);
        if (!num) { failed++; continue; }
        let good: string[] = [];
        try {
          good = parsePoseidonChapterImages(await resilientHtml(`${BASE}/serie/${slug}/chapter/${num}`), slug);
        } catch { /* keep current pages */ }
        if (!good.length) { failed++; continue; }
        if (good.join() === current.urls.join()) continue;
        const known = new Set(current.urls);
        if (good.length >= current.urls.length && current.urls.every((u) => good.includes(u)) && good.some((u) => known.has(u))) {
          chapters[i] = { ...current, urls: good };
          fixed++;
        } else failed++;
      }
    }),
  );
  if (fixed > 0) {
    const { error: upErr } = await supabaseAdmin.from("library").update({ chapters: chapters as never }).eq("id", id);
    if (upErr) throw new Error("Échec de l'enregistrement");
  }
  return { next: end < chapters.length ? end : null, total: chapters.length, fixed, failed };
}

export async function listPoseidonTitles() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("library")
    .select("id, title")
    .like("chapters->0->urls->>0", "%poseidon-scans.net/api/chapters/%")
    .order("title");
  if (error) throw new Error("Lecture du catalogue impossible");
  return data ?? [];
}
