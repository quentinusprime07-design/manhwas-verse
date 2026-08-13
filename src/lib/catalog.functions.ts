import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertImportAdmin, getChapterRange } from "./import-sources.server";
import { listCatalog, type CatalogEntry } from "./catalog.server";

const sourceEnum = z.enum(["phenix-scans", "poseidon-scans"]);

/** Liste paginée du catalogue d'une source, pour sélection dans l'admin. */
export const browseCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        source: sourceEnum,
        page: z.number().int().min(1).max(100).default(1),
        search: z.string().trim().max(120).default(""),
        genre: z.string().trim().max(60).default(""),
      })
      .parse(data),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ entries: CatalogEntry[]; totalPages: number; availableGenres: string[] }> => {
      await assertImportAdmin(context.userId);
      return listCatalog(data.source, data.page, data.search, data.genre);
    },
  );


/**
 * Importe (ou met à jour) un titre du catalogue : couverture + tous les
 * chapitres disponibles. Un titre par appel pour rester sous le timeout.
 */
export const importCatalogEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        source: sourceEnum,
        slug: z.string().trim().min(1).max(200),
        title: z.string().trim().min(1).max(300),
        cover: z.string().trim().max(2048).default(""),
        genre: z.string().trim().min(1).max(100),
        count: z.number().int().min(0).max(5000).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { detectImportSource } = await import("./import-sources.server");

    const detected = await detectImportSource(data.slug, data.source);
    if (!detected?.count) throw new Error(`Aucun chapitre trouvé pour ${data.title}`);

    const all: Array<{ urls: string[] }> = [];
    const STEP = 20;
    for (let start = 1; start <= detected.count; start += STEP) {
      const end = Math.min(start + STEP - 1, detected.count);
      const { chapters } = await getChapterRange(detected.title, detected.source, start, end);
      for (const c of chapters) if (c.urls.length) all.push({ urls: c.urls });
    }
    if (!all.length) throw new Error(`Aucune page trouvée pour ${data.title}`);

    const { data: existing } = await supabaseAdmin
      .from("library")
      .select("id")
      .ilike("title", data.title)
      .maybeSingle();

    const payload = {
      title: data.title,
      genre: data.genre,
      cover: data.cover || null,
      chapters: all as unknown as never,
      updated_at: new Date().toISOString(),
    };

    if (existing?.id) {
      const { error } = await supabaseAdmin.from("library").update(payload).eq("id", existing.id);
      if (error) throw new Error("Échec de la mise à jour");
    } else {
      const { error } = await supabaseAdmin
        .from("library")
        .insert({ ...payload, stars: 0, col: 0, is_new: true });
      if (error) throw new Error("Échec de la création");
    }

    return { chapters: all.length, pages: all.reduce((n, c) => n + c.urls.length, 0) };
  });
