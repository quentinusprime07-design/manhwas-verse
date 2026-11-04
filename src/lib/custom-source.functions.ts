import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertImportAdmin } from "./import-sources.server";
import { customChapters, customPages, listCustom, normalizeBase } from "./custom-source.server";

/** Liste les sources ajoutées par l'admin. */
export const listCustomSources = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertImportAdmin(context.userId);
    const { data } = await context.supabase
      .from("custom_sources")
      .select("id, name, base_url")
      .order("created_at");
    return data ?? [];
  });

/** Ajoute une source : vérifie qu'on y trouve bien des séries. */
export const addCustomSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ name: z.string().trim().max(80).default(""), url: z.string().trim().min(4).max(500) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    let base: string;
    try {
      base = normalizeBase(data.url);
    } catch {
      throw new Error("URL invalide");
    }
    const test = await listCustom(base, 1, "");
    if (!test.entries.length)
      throw new Error("Aucun manhwa détecté sur ce site (site non compatible ou bloqué)");
    const name = data.name || new URL(base).host.replace(/^www\./, "");
    const { error } = await context.supabase
      .from("custom_sources")
      .upsert({ name, base_url: base }, { onConflict: "base_url" });
    if (error) throw new Error("Impossible d'enregistrer la source");
    return { name, found: test.entries.length };
  });

export const deleteCustomSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    await context.supabase.from("custom_sources").delete().eq("id", data.id);
    return { ok: true };
  });

export const browseCustomSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        page: z.number().int().min(1).max(200).default(1),
        search: z.string().trim().max(120).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    const { data: src } = await context.supabase
      .from("custom_sources")
      .select("base_url")
      .eq("id", data.id)
      .maybeSingle();
    if (!src) throw new Error("Source introuvable");
    return listCustom(src.base_url, data.page, data.search);
  });

export const getCustomChapters = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ url: z.string().url().max(1000) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    return customChapters(data.url);
  });

export const getCustomPages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ urls: z.array(z.string().url().max(1000)).min(1).max(8) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    return Promise.all(data.urls.map((u) => customPages(u).catch(() => [] as string[])));
  });

/** Enregistre le manhwa importé dans la bibliothèque. */
export const saveCustomEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        title: z.string().trim().min(1).max(300),
        cover: z.string().trim().max(2048).default(""),
        genre: z.string().trim().min(1).max(100),
        chapters: z.array(z.object({ urls: z.array(z.string().max(2048)).min(1).max(500) })).min(1).max(5000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin
      .from("library")
      .select("id")
      .ilike("title", data.title)
      .maybeSingle();
    const payload = {
      title: data.title,
      genre: data.genre,
      cover: data.cover || null,
      chapters: data.chapters as unknown as never,
      updated_at: new Date().toISOString(),
    };
    const { error } = existing?.id
      ? await supabaseAdmin.from("library").update(payload).eq("id", existing.id)
      : await supabaseAdmin.from("library").insert({ ...payload, stars: 0, col: 0, is_new: true });
    if (error) throw new Error("Échec de l'enregistrement");
    return { chapters: data.chapters.length };
  });
