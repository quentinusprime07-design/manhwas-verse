import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { poseidonTitles, repairPoseidonOrder } from "@/lib/poseidon-repair.functions";

const DONE_KEY = "poseidon-repair-done";

export function PoseidonRepair() {
  const qc = useQueryClient();
  const list = useServerFn(poseidonTitles);
  const repair = useServerFn(repairPoseidonOrder);
  const [state, setState] = useState<{ done: number; total: number; title: string; fixed: number; failed: number } | null>(null);
  const running = !!state && state.done < state.total;

  const run = async () => {
    if (!confirm("Remettre dans l'ordre les pages des chapitres Poseidon Scans ? Cela peut prendre une vingtaine de minutes, gardez l'onglet ouvert.")) return;
    let fixed = 0;
    let failed = 0;
    try {
      const titles = await list();
      // Titles already repaired are remembered so an interrupted run resumes.
      const doneIds = new Set<string>(JSON.parse(localStorage.getItem(DONE_KEY) ?? "[]") as string[]);
      for (let t = 0; t < titles.length; t++) {
        const row = titles[t]!;
        if (doneIds.has(row.id)) continue;
        setState({ done: t, total: titles.length, title: row.title, fixed, failed });
        let start: number | null = 0;
        while (start !== null) {
          let r: { next: number | null; fixed: number; failed: number };
          try {
            r = await repair({ data: { id: row.id, start } });
          } catch {
            // Skip a title the site refused instead of stopping the whole run.
            r = { next: null, fixed: 0, failed: 1 };
          }
          fixed += r.fixed;
          failed += r.failed;
          start = r.next;
          setState({ done: t, total: titles.length, title: row.title, fixed, failed });
        }
        doneIds.add(row.id);
        localStorage.setItem(DONE_KEY, JSON.stringify([...doneIds]));
      }
      setState({ done: titles.length, total: titles.length, title: "", fixed, failed });
      toast.success(`${fixed} chapitre(s) remis dans l'ordre${failed ? `, ${failed} non vérifiable(s)` : ""}`);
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
          <div className="text-sm font-bold">🧩 Ordre des pages Poseidon</div>
          <div className="truncate text-xs text-muted-foreground">
            {state
              ? running
                ? `${state.done + 1}/${state.total} · ${state.title} · ${state.fixed} corrigé(s)`
                : `Terminé · ${state.fixed} chapitre(s) corrigé(s)`
              : "Vérifie chaque chapitre et remet les pages dans le bon ordre"}
          </div>
        </div>
        <button
          onClick={run}
          disabled={running}
          className="shrink-0 rounded-md bg-brand-gradient px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        >
          {running ? "Réparation…" : "Réparer l'ordre"}
        </button>
      </div>
    </div>
  );
}
