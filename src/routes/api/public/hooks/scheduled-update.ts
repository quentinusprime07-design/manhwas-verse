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
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Clé partagée stockée en base (lisible uniquement par le service interne)
        const provided = request.headers.get("x-cron-key") ?? request.headers.get("apikey") ?? "";
        const { data: auth } = await supabaseAdmin
          .from("cron_auth")
          .select("token")
          .eq("id", true)
          .maybeSingle();
        const expected = auth?.token ?? process.env["SUPABASE_ANON_KEY"] ?? "";
        if (!provided || !expected || provided !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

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
