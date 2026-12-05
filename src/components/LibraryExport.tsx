import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

function download(text: string, filename: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Exporte toute la bibliothèque (avec tous les chapitres et pages) en fichier code. */
export function LibraryExport() {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState<{ ts: string; json: string; count: number } | null>(null);

  const run = async () => {
    setBusy(true);
    setReady(null);
    setProgress(0);
    try {
      const rows: unknown[] = [];
      const size = 10;
      for (let from = 0; ; from += size) {
        const { data, error } = await supabase
          .from("library")
          .select("id, title, genre, stars, col, cover, is_new, is_completed, is_paused, is_x_manhwa")
          .order("title")
          .range(from, from + size - 1);
        if (error) throw error;
        for (const row of data ?? []) {
          const { data: chapters } = await supabase.rpc("get_library_chapters", { _id: row.id });
          rows.push({ ...row, chapters: chapters ?? [] });
        }
        setProgress(rows.length);
        if (!data || data.length < size) break;
      }
      const json = JSON.stringify(rows, null, 2);
      const ts =
        `// Export Manhwa Verse — ${new Date().toISOString()} — ${rows.length} titres\n` +
        `export type ExportedManga = { id: string; title: string; genre: string; stars: number; col: number; cover: string | null; is_new: boolean; is_completed: boolean; is_paused: boolean; is_x_manhwa: boolean; chapters: Array<{ urls?: string[] }> };\n\n` +
        `export const library: ExportedManga[] = ${json};\n`;
      setReady({ ts, json, count: rows.length });
      toast.success(`${rows.length} manhwas prêts à télécharger`);
    } catch (e) {
      toast.error((e as Error).message || "Export impossible");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-6 rounded-lg border border-border bg-card p-4">
      <div className="mb-2 text-sm font-bold">💾 Exporter tous les manhwas en code</div>
      <p className="mb-3 text-xs text-muted-foreground">
        Titres, couvertures, statuts et toutes les pages de chaque chapitre.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={run}
          className="rounded-md bg-brand-gradient px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? `Préparation… ${progress}` : "Préparer l'export"}
        </button>
        {ready && (
          <>
            <button type="button" onClick={() => download(ready.ts, "manhwas.ts", "text/plain;charset=utf-8")}
              className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold">
              Télécharger .ts ({ready.count})
            </button>
            <button type="button" onClick={() => download(ready.json, "manhwas.json", "application/json")}
              className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold">
              Télécharger .json
            </button>
            <button type="button"
              onClick={() => navigator.clipboard.writeText(ready.ts).then(() => toast.success("Code copié"), () => toast.error("Copie impossible (fichier trop gros ?)"))}
              className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold">
              Copier le code
            </button>
          </>
        )}
      </div>
    </div>
  );
}
