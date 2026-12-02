import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertImportAdmin } from "./import-sources.server";
import { listPoseidonTitles, repairPoseidonSlice } from "./poseidon-repair.server";

export const poseidonTitles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertImportAdmin(context.userId);
    return listPoseidonTitles();
  });

export const repairPoseidonOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), start: z.number().int().min(0) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    return repairPoseidonSlice(data.id, data.start);
  });
