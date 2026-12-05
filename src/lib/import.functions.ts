import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertImportAdmin, detectImportSource, getChapterRange } from "./import-sources.server";

const importSourceSchema = z.enum(["auto", "anime-sama", "raijin-scans", "phenix-scans", "poseidon-scans", "ortega-scans"]);
type ImportSource = z.infer<typeof importSourceSchema>;
type ResolvedSource = Exclude<ImportSource, "auto">;

const titleSchema = z.object({
  title: z.string().trim().min(1).max(300),
  source: importSourceSchema.default("auto"),
});

// Detect total number of chapters available from the configured scan sources.
export const detectChapterCount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => titleSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    const detected = await detectImportSource(data.title, data.source);
    if (!detected) {
      return {
        count: 0,
        source: null,
        title: data.title,
        error: `Aucun scan trouvé pour « ${data.title} » sur Anime-Sama, Phenix Scans, Poseidon Scans, Ortega Scans ou Raijin Scans`,
      };
    }
    return { ...detected, error: null };
  });

const rangeSchema = z.object({
  title: z.string().trim().min(1).max(300),
  source: importSourceSchema.default("auto"),
  start: z.number().int().min(1).max(100000),
  end: z.number().int().min(1).max(100000),
});

// Probe a range of chapters [start, end] and build their page URLs.
export const probeChapterRange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => rangeSchema.parse(data))
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    const { start, end } = data;
    if (end < start || end - start > 30) throw new Error("Plage invalide (max 30 chapitres)");

    const detected = data.source === "auto" ? await detectImportSource(data.title, data.source) : null;
    const source = detected?.source ?? (data.source === "auto" ? "anime-sama" : data.source);
    const title = detected?.title ?? data.title;
    return getChapterRange(title, source as ResolvedSource, start, end);
  });
