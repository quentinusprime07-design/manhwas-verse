import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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

export type PremiumUser = {
  id: string;
  email: string | null;
  username: string | null;
  is_premium: boolean;
  premium_until: string | null;
};

/** Liste des comptes (admin seulement) pour gérer le premium. */
export const listUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ search: z.string().trim().max(120).optional() }).parse(data ?? {}),
  )
  .handler(async ({ data, context }): Promise<PremiumUser[]> => {
    const supabaseAdmin = await assertAdmin(context.userId);
    let q = supabaseAdmin
      .from("profiles")
      .select("id, email, username, is_premium, premium_until")
      .order("created_at", { ascending: false })
      .limit(100);
    if (data.search) q = q.or(`email.ilike.%${data.search}%,username.ilike.%${data.search}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error("Lecture des comptes impossible");
    return (rows ?? []) as PremiumUser[];
  });

/** Active/désactive le premium d'un compte, avec date de fin optionnelle. */
export const setUserPremium = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        is_premium: z.boolean(),
        days: z.number().int().min(0).max(3650).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const supabaseAdmin = await assertAdmin(context.userId);
    const until =
      data.is_premium && data.days && data.days > 0
        ? new Date(Date.now() + data.days * 86_400_000).toISOString()
        : null;
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ is_premium: data.is_premium, premium_until: until })
      .eq("id", data.userId);
    if (error) throw new Error("Échec de la mise à jour");
    return { ok: true };
  });

export type PremiumStats = {
  totalMembers: number;
  premiumCount: number;
  unlimitedCount: number;
  expiringSoon: number;
  active: PremiumUser[];
};

/** Tableau de bord premium (admin seulement). */
export const premiumStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PremiumStats> => {
    const supabaseAdmin = await assertAdmin(context.userId);
    const [{ count: total }, { data: rows, error }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
      supabaseAdmin
        .from("profiles")
        .select("id, email, username, is_premium, premium_until")
        .eq("is_premium", true),
    ]);
    if (error) throw new Error("Lecture des statistiques impossible");
    const now = Date.now();
    const active = ((rows ?? []) as PremiumUser[])
      .filter((u) => !u.premium_until || new Date(u.premium_until).getTime() > now)
      .sort((a, b) =>
        (a.premium_until ? new Date(a.premium_until).getTime() : Infinity) -
        (b.premium_until ? new Date(b.premium_until).getTime() : Infinity),
      );
    return {
      totalMembers: total ?? 0,
      premiumCount: active.length,
      unlimitedCount: active.filter((u) => !u.premium_until).length,
      expiringSoon: active.filter(
        (u) => u.premium_until && new Date(u.premium_until).getTime() - now < 7 * 86_400_000,
      ).length,
      active,
    };
  });
