import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertImportAdmin } from "./import-sources.server";

export type Schedule = {
  enabled: boolean;
  hour_utc: number;
  include_completed: boolean;
  interval_hours: number;
};

export type UpdateRun = {
  id: string;
  trigger: string;
  status: string;
  total: number;
  succeeded: number;
  failed: number;
  cursor: number;
  include_completed: boolean;
  started_at: string;
  finished_at: string | null;
  new_chapters: number;
  details: Array<{ title: string; ok: boolean; added?: number; error: string | null }>;
};


export const getSchedule = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Schedule> => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("update_schedule")
      .select("enabled, hour_utc, include_completed, interval_hours")
      .eq("id", true)
      .maybeSingle();
    return data ?? { enabled: false, hour_utc: 3, include_completed: false, interval_hours: 24 };
  });

export const saveSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        enabled: z.boolean(),
        hour_utc: z.number().int().min(0).max(23),
        include_completed: z.boolean(),
        interval_hours: z.union([z.literal(6), z.literal(12), z.literal(24)]),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("update_schedule")
      .upsert({ id: true, ...data, updated_at: new Date().toISOString() });
    if (error) throw new Error("Échec de l'enregistrement de la planification");
    return { ok: true };
  });

export const listRuns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<UpdateRun[]> => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("update_runs")
      .select("id, trigger, status, total, succeeded, failed, cursor, include_completed, started_at, finished_at, new_chapters, details")
      .order("started_at", { ascending: false })
      .limit(15);
    return (data ?? []) as UpdateRun[];
  });

export const recordRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        total: z.number().int().min(0),
        succeeded: z.number().int().min(0),
        failed: z.number().int().min(0),
        include_completed: z.boolean(),
        failures: z.array(z.string().max(300)).max(50),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("update_runs").insert({
      trigger: "manual",
      status: "done",
      total: data.total,
      succeeded: data.succeeded,
      failed: data.failed,
      include_completed: data.include_completed,
      details: data.failures.map((title) => ({ title, ok: false })) as unknown as never,
      finished_at: new Date().toISOString(),
    });
    return { ok: true };
  });

/** Lance tout de suite une exécution (ou avance celle en cours d'un lot). */
export const runUpdateStep = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertImportAdmin(context.userId);
    const { stepCatalogUpdate } = await import("./bulk-runner.server");
    const r = await stepCatalogUpdate({ force: true });
    return { finished: "finished" in r, skipped: "skipped" in r ? String(r.skipped) : null };
  });

/** Met à jour un seul manhwa (ajoute uniquement les nouveaux chapitres). */
export const updateSingleTitle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin.from("library").select("id, title").eq("id", data.id).maybeSingle();
    if (!row) throw new Error("Manhwa introuvable");
    const { updateOne } = await import("./bulk-runner.server");
    return updateOne(row);
  });
