import { createFileRoute } from "@tanstack/react-router";
import { stepCatalogUpdate } from "@/lib/bulk-runner.server";

/**
 * Appelé régulièrement par le planificateur. Traite un lot de titres :
 * démarre une exécution à l'heure planifiée, la reprend sinon, et notifie
 * les administrateurs par e-mail à la fin.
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

        try {
          const result = await stepCatalogUpdate();
          return Response.json({ ok: true, ...result });
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
        }
      },
    },
  },
});

