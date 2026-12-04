import { resilientHtml } from "./proxy-fetch.server";
import { customPages } from "./custom-source.server";

const CHUNK = 15;
type Chapter = { urls: string[] } & Record<string, unknown>;

/** Next.js scan sites (e.g. Ortega) serve pages as <host>/api/chapters/<slug>/<id>/image/<n>. */
function sourceOf(chapters: Chapter[]) {
  for (const c of chapters) {
    for (const u of c.urls ?? []) {
      const m = u.match(/^(https?:\/\/[^/]+)\/api\/chapters\/([^/]+)\/[^/]+\/image\/\d+/);
      if (m) return { base: m[1]!, slug: m[2]! };
    }
  }
  return null;
}

async function chapterNumbers(base: string, slug: string) {
  const html = await resilientHtml(`${base}/serie/${encodeURIComponent(slug)}`);
  const nums = new Set<number>();
  for (const m of html.matchAll(/\\?"id\\?":\\?"[^"\\]+\\?",\\?"number\\?":(\d+(?:\.\d+)?)/g)) nums.add(Number(m[1]));
  return [...nums].sort((a, b) => a - b);
}

/** Re-fetch one slice of an X-Manhwa title's chapters in reading order, adding missing chapters. */
export async function repairXSlice(id: string, start: number) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row, error } = await supabaseAdmin.from("library").select("chapters").eq("id", id).maybeSingle();
  if (error || !row) throw new Error("Manhwa introuvable");
  const chapters = ((row.chapters as unknown as Chapter[]) ?? []).filter(Boolean);
  const src = sourceOf(chapters);
  if (!src) return { next: null, total: chapters.length, fixed: 0, failed: 0 };
  const nums = await chapterNumbers(src.base, src.slug);
  if (!nums.length) return { next: null, total: chapters.length, fixed: 0, failed: 1 };

  const end = Math.min(nums.length, start + CHUNK);
  let fixed = 0;
  let failed = 0;
  let cursor = start;
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (cursor < end) {
        const i = cursor++;
        let pages: string[] = [];
        try {
          pages = await customPages(`${src.base}/serie/${src.slug}/chapter/${nums[i]}`);
        } catch { /* keep current pages */ }
        pages = pages.filter((u) => /\/api\/chapters\/[^/]+\/[^/]+\/image\/\d+/.test(u) && u.includes(`/${src.slug}/`));
        if (!pages.length) { failed++; continue; }
        const cur = chapters[i];
        if (cur?.urls?.join() === pages.join()) continue;
        chapters[i] = { ...(cur ?? {}), urls: pages };
        fixed++;
      }
    }),
  );
  // Fill gaps so the chapter list never has holes.
  for (let i = 0; i < chapters.length; i++) if (!chapters[i]) chapters[i] = { urls: [] };
  if (fixed > 0) {
    const { error: upErr } = await supabaseAdmin.from("library").update({ chapters: chapters as never }).eq("id", id);
    if (upErr) throw new Error("Échec de l'enregistrement");
  }
  return { next: end < nums.length ? end : null, total: nums.length, fixed, failed };
}

export async function listXTitles() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("library").select("id, title").eq("is_x_manhwa", true).order("title");
  if (error) throw new Error("Lecture du catalogue impossible");
  return data ?? [];
}
