import { createFileRoute } from "@tanstack/react-router";
import { resilientJson } from "@/lib/proxy-fetch.server";

export const Route = createFileRoute("/api/public/phenix-probe")({
  server: {
    handlers: {
      GET: async () => {
        const body = await resilientJson<{ mangas?: Array<{ title: string }> }>(
          "https://api.phenix-scans.co/api/front/manga?page=1&limit=3",
        );
        return new Response(
          JSON.stringify({ ok: !!body, count: body?.mangas?.length ?? 0 }),
          { headers: { "content-type": "application/json" } },
        );
      },
    },
  },
});
