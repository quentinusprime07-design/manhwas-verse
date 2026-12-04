import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { repairXOrder, xTitles } from "@/lib/x-repair.functions";

export function XRepair() {
  const qc = useQueryClient();
  const list = useServerFn(xTitles);
  const repair = useServerFn(repairXOrder);
  const [state, setState] = useState<{ done: number; total: number; title: string; fixed: number } | null>(null);
  const running = !!state && state.done < state.total;

  const run = async () => {
    if (!confirm("Remettre en ordre les pages et chapitres des X-Manhwa ? Gardez l'onglet ouvert pendant l'opération.")) return;
    let fixed = 0;
    let failed = 0;
    try {
      const titles = await list();
      for (let t = 0; t < titles.length; t++) {
        const row = titles[t]!;
        setState({ done: t, total: titles.length, title: row.title, fixed });
        let start: number | null = 0;
        while (start !== null) {
          let r: { next: number | null; fixed: number; failed: number };
          try {
            r = await repair({ data: { id: row.id, start } });
          } catch {
            r = { next: null, fixed: 0, failed: 1 };
          }
          fixed += r.fixed;
          failed += r.failed;
          start = r.next;
          setState({ done: t, total: titles.length, title: row.title, fixed });
        }
      }
      setState({ done: titles.length, total: titles.length, title: "", fixed });
      toast.success(`${fixed} chapitre(s) réorganisé(s)${failed ? `, ${failed} non vérifiable(s)` : ""}`);
    } catch (e) {
      toast.error((e as Error).message);
      setState(null);
    } finally {
      qc.invalidateQueries({ queryKey: ["library"] });
    }
  };

  return (
    <div className="mb-6 rounded-lg border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <div className="text-sm font-bold">👑 Ordre des pages X-Manhwa</div>
          <div className="truncate text-xs text-muted-foreground">
            {state
              ? running
                ? `${state.done + 1}/${state.total} · ${state.title} · ${state.fixed} corrigé(s)`
                : `Terminé · ${state.fixed} chapitre(s) corrigé(s)`
              : "Récupère tous les chapitres et remet les pages dans le bon ordre"}
          </div>
        </div>
        <button
          onClick={run}
          disabled={running}
          className="shrink-0 rounded-md bg-brand-gradient px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        >
          {running ? "Réparation…" : "Réorganiser"}
        </button>
      </div>
    </div>
  );
}
