import { createFileRoute } from "@tanstack/react-router";

/** Sert une couverture copiée dans notre stockage, avec un cache long. */
export const Route = createFileRoute("/api/public/cover/$file")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const file = params.file;
        if (!/^[0-9a-f-]{36}\.(webp|jpg|png|gif|avif)$/.test(file)) {
          return new Response("Not found", { status: 404 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from("covers").download(file);
        if (error || !data) return new Response("Not found", { status: 404 });
        return new Response(data, {
          headers: {
            "Content-Type": data.type || "image/webp",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      },
    },
  },
});
