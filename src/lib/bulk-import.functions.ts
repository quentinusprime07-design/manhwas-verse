import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  assertImportAdmin,
  detectImportSource,
  getChapterRange,
  type ResolvedSource,
} from "./import-sources.server";

const batchSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(4),
  concurrency: z.number().int().min(1).max(3).default(2),
  source: z.enum(["auto", "poseidon-scans", "anime-sama"]).default("auto"),
});

export type BulkUpdateResult = {
  id: string;
  title: string;
  ok: boolean;
  chapters: number;
  pages: number;
  source: ResolvedSource | null;
  error: string | null;
};

// Simple concurrency-limited runner (no external deps, Worker-safe).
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
 * Update a small batch of manhwas server-side with bounded concurrency.
 * The client drives the overall queue by sending successive batches, which
 * keeps each request well under the serverless timeout.
 */
export const updateMangaBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => batchSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ results: BulkUpdateResult[] }> => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error } = await supabaseAdmin
      .from("library")
      .select("id, title")
      .in("id", data.ids);
    if (error) throw new Error("Lecture du catalogue impossible");

    const results = await runWithLimit(rows ?? [], data.concurrency, async (row) => {
      const base: BulkUpdateResult = {
        id: row.id,
        title: row.title,
        ok: false,
        chapters: 0,
        pages: 0,
        source: null,
        error: null,
      };
      try {
        const detected = await detectImportSource(row.title, data.source);
        if (!detected?.count) return { ...base, error: "Aucun scan trouvé" };

        const all: Array<{ urls: string[] }> = [];
        const STEP = 20;
        for (let start = 1; start <= detected.count; start += STEP) {
          const end = Math.min(start + STEP - 1, detected.count);
          const { chapters } = await getChapterRange(detected.title, detected.source, start, end);
          for (const c of chapters) if (c.urls.length) all.push({ urls: c.urls });
        }
        if (!all.length) return { ...base, error: "Aucune page trouvée" };

        const { error: upErr } = await supabaseAdmin
          .from("library")
          .update({ chapters: all as unknown as never, updated_at: new Date().toISOString() })
          .eq("id", row.id);
        if (upErr) return { ...base, error: "Échec de l'enregistrement" };

        return {
          ...base,
          ok: true,
          chapters: all.length,
          pages: all.reduce((n, c) => n + c.urls.length, 0),
          source: detected.source,
        };
      } catch (e) {
        return { ...base, error: (e as Error).message };
      }
    });

    return { results };
  });

export type PreviewResult = { id: string; title: string; found: boolean; chapters: number };

/**
 * Aperçu de migration : vérifie pour chaque manhwa si la source cible le
 * propose, SANS modifier la bibliothèque. Même découpage en lots que
 * updateMangaBatch pour rester sous le timeout serverless.
 */
export const previewMigrationBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => batchSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ results: PreviewResult[] }> => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error } = await supabaseAdmin
      .from("library")
      .select("id, title")
      .in("id", data.ids);
    if (error) throw new Error("Lecture du catalogue impossible");

    // Anime-Sama passe par Firecrawl (rendu JS) : on sérialise et on espace
    // les appels pour ne pas dépasser la limite de requêtes par minute.
    const isAnimeSama = data.source === "anime-sama";
    const limit = isAnimeSama ? 1 : data.concurrency;
    const results = await runWithLimit(rows ?? [], limit, async (row) => {
      try {
        const detected = await detectImportSource(row.title, data.source);
        if (isAnimeSama) await new Promise((r) => setTimeout(r, 800));
        return { id: row.id, title: row.title, found: !!detected?.count, chapters: detected?.count ?? 0 };
      } catch {
        return { id: row.id, title: row.title, found: false, chapters: 0 };
      }
    });
    return { results };
  });

/** Liste les manhwas dont les chapitres viennent actuellement de Phenix Scans. */
export const listPhenixManga = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ items: Array<{ id: string; title: string }> }> => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const items: Array<{ id: string; title: string }> = [];
    const PAGE = 40;
    for (let from = 0; from < 5000; from += PAGE) {
      const { data: rows, error } = await supabaseAdmin
        .from("library")
        .select("id, title, chapters")
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) throw new Error("Lecture du catalogue impossible");
      for (const r of rows ?? []) {
        if (/phenix-scans/i.test(JSON.stringify(r.chapters ?? ""))) items.push({ id: r.id, title: r.title });
      }
      if (!rows || rows.length < PAGE) break;
    }
    return { items };
  });
