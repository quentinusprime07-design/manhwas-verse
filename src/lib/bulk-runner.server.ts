import { detectImportSource, getChapterRange } from "./import-sources.server";

export type RunDetail = { title: string; ok: boolean; chapters: number; error: string | null };

async function runWithLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]!);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Full-catalogue chapter refresh, executed server-side and journaled in
 * public.update_runs. Used by the scheduled cron endpoint.
 */
export async function runCatalogUpdate(opts: { trigger: string; includeCompleted: boolean }) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  let query = supabaseAdmin
    .from("library")
    .select("id, title, is_completed")
    .eq("is_paused", false);
  if (!opts.includeCompleted) query = query.eq("is_completed", false);
  const { data: rows, error } = await query;
  if (error) throw new Error("Lecture du catalogue impossible");
  const targets = rows ?? [];

  const { data: run } = await supabaseAdmin
    .from("update_runs")
    .insert({
      trigger: opts.trigger,
      status: "running",
      total: targets.length,
      include_completed: opts.includeCompleted,
    })
    .select("id")
    .single();

  const details = await runWithLimit(targets, 2, async (row): Promise<RunDetail> => {
    try {
      const detected = await detectImportSource(row.title, "auto");
      if (!detected?.count) return { title: row.title, ok: false, chapters: 0, error: "Aucun scan trouvé" };
      const all: Array<{ urls: string[] }> = [];
      const STEP = 20;
      for (let start = 1; start <= detected.count; start += STEP) {
        const end = Math.min(start + STEP - 1, detected.count);
        const { chapters } = await getChapterRange(detected.title, detected.source, start, end);
        for (const c of chapters) if (c.urls.length) all.push({ urls: c.urls });
      }
      if (!all.length) return { title: row.title, ok: false, chapters: 0, error: "Aucune page trouvée" };
      const { error: upErr } = await supabaseAdmin
        .from("library")
        .update({ chapters: all as unknown as never, updated_at: new Date().toISOString() })
        .eq("id", row.id);
      if (upErr) return { title: row.title, ok: false, chapters: 0, error: "Échec de l'enregistrement" };
      return { title: row.title, ok: true, chapters: all.length, error: null };
    } catch (e) {
      return { title: row.title, ok: false, chapters: 0, error: (e as Error).message };
    }
  });

  const succeeded = details.filter((d) => d.ok).length;
  const failed = details.length - succeeded;

  if (run?.id) {
    await supabaseAdmin
      .from("update_runs")
      .update({
        status: "done",
        succeeded,
        failed,
        details: details.filter((d) => !d.ok).slice(0, 50) as unknown as never,
        finished_at: new Date().toISOString(),
      })
      .eq("id", run.id);
  }

  return { total: targets.length, succeeded, failed };
}
