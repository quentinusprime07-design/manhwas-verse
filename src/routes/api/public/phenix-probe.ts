import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/phenix-probe")({
  server: {
    handlers: {
      GET: async () => {
        const key = process.env["FIRECRAWL_API_KEY"];
        const out: Record<string, unknown> = { hasKey: !!key };
        if (key) {
          try {
            const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
              method: "POST",
              headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                url: "https://api.phenix-scans.co/api/front/manga?page=1&limit=3",
                formats: ["rawHtml"],
                onlyMainContent: false,
              }),
            });
            out["status"] = res.status;
            out["snippet"] = (await res.text()).slice(0, 300);
          } catch (e) {
            out["err"] = String(e);
          }
        }
        return new Response(JSON.stringify(out), {
          headers: { "content-type": "application/json" },
        });
      },
    },
  },
});
