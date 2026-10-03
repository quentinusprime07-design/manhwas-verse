import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { coverStats, mirrorCovers } from "@/lib/covers.functions";

export function CoverMirror() {
  const qc = useQueryClient();
  const getStats = useServerFn(coverStats);
  const mirror = useServerFn(mirrorCovers);
  const { data: stats, refetch } = useQuery({ queryKey: ["cover-stats"], queryFn: () => getStats() });
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ copied: 0, failed: [] as { id: string; title: string }[] });

  const run = async () => {
    setRunning(true);
    const failed: { id: string; title: string }[] = [];
    let copied = 0;
    try {
      for (;;) {
        const r = await mirror({ data: { skip: failed.map((f) => f.id) } });
        copied += r.copied;
        failed.push(...r.failed);
        setProgress({ copied, failed: [...failed] });
        if (r.remaining === 0 || (r.copied === 0 && r.failed.length === 0)) break;
      }
      toast.success(`${copied} couverture(s) copiée(s)${failed.length ? `, ${failed.length} impossible(s)` : ""}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setRunning(false);
      refetch();
      qc.invalidateQueries({ queryKey: ["library"] });
    }
  };

  return (
    <div className="mb-6 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-bold">🖼️ Couvertures sur mon stockage</div>
          {stats && (
            <div className="text-xs text-muted-foreground">
              {stats.local}/{stats.total} copiées · {stats.remaining} encore sur les sites sources
            </div>
          )}
        </div>
        <button
          onClick={run}
          disabled={running || stats?.remaining === 0}
          className="rounded-md bg-brand-gradient px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        >
          {running ? `Copie… ${progress.copied}` : "Copier les couvertures"}
        </button>
      </div>
      {progress.failed.length > 0 && !running && (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer">
            {progress.failed.length} couverture(s) bloquée(s) par le site source
          </summary>
          <p className="mt-1">{progress.failed.map((f) => f.title).join(", ")}</p>
        </details>
      )}
    </div>
  );
}
