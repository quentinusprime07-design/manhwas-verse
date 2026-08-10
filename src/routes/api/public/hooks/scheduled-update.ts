import { createFileRoute } from "@tanstack/react-router";
import { runCatalogUpdate } from "@/lib/bulk-runner.server";

/**
 * Called hourly by the scheduler. Runs the global chapter update only when the
 * admin-configured hour matches the current UTC hour and scheduling is enabled.
 */
export const Route = createFileRoute("/api/public/hooks/scheduled-update")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = request.headers.get("apikey");
        if (!key || key !== process.env["SUPABASE_ANON_KEY"]) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: schedule } = await supabaseAdmin
          .from("update_schedule")
          .select("enabled, hour_utc, include_completed")
          .eq("id", true)
          .maybeSingle();

        if (!schedule?.enabled) return Response.json({ skipped: "disabled" });
        if (new Date().getUTCHours() !== schedule.hour_utc) {
          return Response.json({ skipped: "not-scheduled-hour" });
        }

        const result = await runCatalogUpdate({
          trigger: "scheduled",
          includeCompleted: schedule.include_completed,
        });
        return Response.json({ ok: true, ...result });
      },
    },
  },
});
