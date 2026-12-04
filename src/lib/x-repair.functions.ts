import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertImportAdmin } from "./import-sources.server";
import { listXTitles, repairXSlice } from "./x-repair.server";

export const xTitles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertImportAdmin(context.userId);
    return listXTitles();
  });

export const repairXOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), start: z.number().int().min(0) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertImportAdmin(context.userId);
    return repairXSlice(data.id, data.start);
  });
