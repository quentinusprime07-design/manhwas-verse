import { createFileRoute } from "@tanstack/react-router";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

export const Route = createFileRoute("/api/public/phenix-probe")({
  server: {
    handlers: {
      GET: async () => {
        const out: Record<string, unknown> = {};
        try {
          const bare = await fetch("https://api.phenix-scans.co/api/front/manga?page=1&limit=5");
          out["bare"] = bare.status;
        } catch (e) {
          out["bare"] = String(e);
        }
        try {
          const withUa = await fetch("https://api.phenix-scans.co/api/front/manga?page=1&limit=5", {
            headers: { "User-Agent": UA, Referer: "https://phenix-scans.co/" },
          });
          out["ua"] = withUa.status;
          out["snippet"] = (await withUa.text()).slice(0, 200);
        } catch (e) {
          out["ua"] = String(e);
        }
        return new Response(JSON.stringify(out), {
          headers: { "content-type": "application/json" },
        });
      },
    },
  },
});
