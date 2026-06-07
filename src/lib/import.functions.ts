import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BASE = "https://anime-sama.to/s2/scans";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";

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
}

function pageUrl(title: string, chapter: number, page: number) {
  return `${BASE}/${encodeURIComponent(title)}/${chapter}/${page}.jpg`;
}

async function headOk(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: "HEAD", headers: { "User-Agent": UA } });
    return res.ok && (res.headers.get("content-type") || "").startsWith("image");
  } catch {
    return false;
  }
}

// Largest n >= 1 with probe(n) === true (assumes contiguous 1..N). 0 if none.
async function lastIndex(probe: (n: number) => Promise<boolean>): Promise<number> {
  if (!(await probe(1))) return 0;
  let hi = 1;
  while (await probe(hi * 2)) {
    hi *= 2;
    if (hi > 100000) break;
  }
  let lo = hi;
  let high = hi * 2;
  while (lo < high) {
    const mid = Math.ceil((lo + high) / 2);
    if (await probe(mid)) lo = mid;
    else high = mid - 1;
  }
  return lo;
}

const titleSchema = z.object({ title: z.string().trim().min(1).max(200) });

// Detect total number of chapters available for a given anime-sama title.
export const detectChapterCount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => titleSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const count = await lastIndex((n) => headOk(pageUrl(data.title, n, 1)));
    if (count === 0) throw new Error(`Aucun scan trouvé pour « ${data.title} » sur anime-sama`);
    return { count };
  });

const rangeSchema = z.object({
  title: z.string().trim().min(1).max(200),
  start: z.number().int().min(1).max(100000),
  end: z.number().int().min(1).max(100000),
});

// Probe a range of chapters [start, end] and build their page URLs.
export const probeChapterRange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => rangeSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { title, start, end } = data;
    if (end < start || end - start > 30) throw new Error("Plage invalide (max 30 chapitres)");

    const chapters = await Promise.all(
      Array.from({ length: end - start + 1 }, (_, i) => start + i).map(async (chap) => {
        const pages = await lastIndex((p) => headOk(pageUrl(title, chap, p)));
        return {
          chapter: chap,
          urls: Array.from({ length: pages }, (_, p) => pageUrl(title, chap, p + 1)),
        };
      }),
    );
    return { chapters };
  });
