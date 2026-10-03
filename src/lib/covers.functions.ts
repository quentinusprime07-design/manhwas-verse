import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
const LOCAL_PREFIX = "/api/public/cover/";
const EXT: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/avif": "avif",
};

async function assertAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Accès refusé : administrateur requis");
  return supabaseAdmin;
}

async function download(url: string): Promise<{ body: ArrayBuffer; type: string } | null> {
  const origin = (() => {
    try {
      return new URL(url).origin + "/";
    } catch {
      return "";
    }
  })();
  for (const referer of [origin.replace("api.", ""), ""]) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": UA,
          Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
          ...(referer ? { Referer: referer } : {}),
        },
      });
      const type = (res.headers.get("content-type") || "").split(";")[0].trim();
      if (!res.ok || !EXT[type]) continue;
      const body = await res.arrayBuffer();
      if (body.byteLength < 500 || body.byteLength > 5_000_000) continue;
      return { body, type };
    } catch {
      /* essai suivant */
    }
  }
  return null;
}

/** Combien de couvertures sont déjà chez nous / restent sur les sites sources. */
export const coverStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context.userId);
    const { data } = await db.from("library").select("cover");
    const all = (data ?? []).filter((r) => r.cover);
    const local = all.filter((r) => r.cover!.startsWith(LOCAL_PREFIX)).length;
    return { total: all.length, local, remaining: all.length - local };
  });

/**
 * Copie un lot de couvertures externes vers notre stockage.
 * `skip` = ids déjà tentés sans succès dans cette session (évite de boucler).
 */
export const mirrorCovers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ skip: z.array(z.string().uuid()).max(2000).default([]) }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context.userId);
    const { data: rows } = await db.from("library").select("id, title, cover").like("cover", "http%");
    const todo = (rows ?? []).filter((r) => !data.skip.includes(r.id));
    const batch = todo.slice(0, 6);
    const failed: { id: string; title: string }[] = [];
    let copied = 0;
    await Promise.all(
      batch.map(async (r) => {
        const img = await download(r.cover!);
        if (!img) return failed.push({ id: r.id, title: r.title });
        const file = `${r.id}.${EXT[img.type]}`;
        const { error } = await db.storage
          .from("covers")
          .upload(file, img.body, { contentType: img.type, upsert: true, cacheControl: "31536000" });
        if (error) return failed.push({ id: r.id, title: r.title });
        await db.from("library").update({ cover: `${LOCAL_PREFIX}${file}?v=${Date.now()}` }).eq("id", r.id);
        copied++;
      }),
    );
    return { copied, failed, remaining: Math.max(0, todo.length - batch.length) };
  });
