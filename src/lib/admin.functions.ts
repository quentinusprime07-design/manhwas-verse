import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const chapterSchema = z.object({
  urls: z.array(z.string().url().max(2048)).max(2000),
});

const mangaSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(300),
  genre: z.string().trim().min(1).max(100),
  stars: z.number().min(0).max(10),
  col: z.number().int().min(0).max(7),
  cover: z.string().trim().max(2048).nullable(),
  is_new: z.boolean(),
  is_completed: z.boolean().default(false),
  is_paused: z.boolean().default(false),
  is_x_manhwa: z.boolean().default(false),
  chapters: z.array(chapterSchema).max(5000),
});

// Re-verify admin role on the server, then perform the write with the admin
// client. RLS already protects the table, but this gives a server-side backstop
// independent of any client-side `isAdmin` state.
async function assertAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error("Vérification du rôle impossible");
  if (!data) throw new Error("Accès refusé : administrateur requis");
  return supabaseAdmin;
}

export const upsertManga = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => mangaSchema.parse(data))
  .handler(async ({ data, context }) => {
    const supabaseAdmin = await assertAdmin(context.userId);
    const payload = {
      title: data.title,
      genre: data.genre,
      stars: data.stars,
      col: data.col,
      cover: data.cover,
      is_new: data.is_new,
      is_completed: data.is_completed,
      is_paused: data.is_paused,
      is_x_manhwa: data.is_x_manhwa,
      chapters: data.chapters as unknown as never,
      updated_at: new Date().toISOString(),
    };
    if (data.id) {
      const { error } = await supabaseAdmin.from("library").update(payload).eq("id", data.id);
      if (error) throw new Error("Échec de la mise à jour");
    } else {
      const { error } = await supabaseAdmin.from("library").insert(payload);
      if (error) throw new Error("Échec de la création");
    }
    return { ok: true };
  });

/** Lightweight toggle so marking a manhwa "terminé" never re-validates its chapters. */
export const setMangaCompleted = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), is_completed: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const supabaseAdmin = await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("library")
      .update({ is_completed: data.is_completed })
      .eq("id", data.id);
    if (error) throw new Error("Échec de la mise à jour");
    return { ok: true };
  });

export const deleteManga = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const supabaseAdmin = await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("library").delete().eq("id", data.id);
    if (error) throw new Error("Échec de la suppression");
    return { ok: true };
  });

/** Idem pour le statut « en pause » (exclu des mises à jour globales). */
export const setMangaPaused = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), is_paused: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const supabaseAdmin = await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("library")
      .update({ is_paused: data.is_paused })
      .eq("id", data.id);
    if (error) throw new Error("Échec de la mise à jour");
    return { ok: true };
  });

/** Classe un titre dans l'espace X-Manhwa réservé aux membres premium. */
export const setMangaX = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), is_x_manhwa: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const supabaseAdmin = await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("library")
      .update({ is_x_manhwa: data.is_x_manhwa })
      .eq("id", data.id);
    if (error) throw new Error("Échec de la mise à jour");
    return { ok: true };
  });
