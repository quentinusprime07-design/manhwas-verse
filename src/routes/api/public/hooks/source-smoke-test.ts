import { createFileRoute } from "@tanstack/react-router";

// Public, read-only health endpoint. Runs the import smoke test against each
// source's example URL so a post-deploy check (or cron) can confirm every
// scan source still resolves chapters. No secrets, no writes.
export const Route = createFileRoute("/api/public/hooks/source-smoke-test")({
  server: {
    handlers: {
      GET: async () => {
        const { runSourceSmokeTest } = await import("@/lib/import-sources.server");
        const results = await runSourceSmokeTest();
        const allOk = results.every((r) => r.ok);
        return new Response(JSON.stringify({ ok: allOk, results }, null, 2), {
          status: allOk ? 200 : 503,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
