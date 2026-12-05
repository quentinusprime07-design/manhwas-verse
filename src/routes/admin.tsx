import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, X, Upload, DownloadCloud } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useLibrary, type Manga } from "@/hooks/use-library";
import { upsertManga, deleteManga, setMangaCompleted, setMangaPaused, setMangaX } from "@/lib/admin.functions";
import { detectChapterCount, probeChapterRange } from "@/lib/import.functions";
import { listPhenixManga, updateMangaBatch, previewMigrationBatch } from "@/lib/bulk-import.functions";
import { getSchedule, saveSchedule, listRuns, recordRun, runUpdateStep } from "@/lib/schedule.functions";

import { CatalogBrowser } from "@/components/CatalogBrowser";
import { PremiumUsers } from "@/components/PremiumUsers";
import { LibraryExport } from "@/components/LibraryExport";
import { CoverMirror } from "@/components/CoverMirror";
import { PoseidonRepair } from "@/components/PoseidonRepair";
import { XRepair } from "@/components/XRepair";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { genres, slugify } from "@/lib/mv";


export const Route = createFileRoute("/admin")({
  head: () => pageHead("Administration", "Gestion du catalogue, des mises à jour et des membres ManhwaVerse."),
  component: Admin,
});

type FormState = {
  id?: string;
  title: string;
  genre: string;
  stars: number;
  col: number;
  cover: string;
  is_new: boolean;
  is_completed: boolean;
  is_paused: boolean;
  is_x_manhwa: boolean;
  chapters: Array<{ urls: string[] }>;
};

type ImportSource = "auto" | "anime-sama" | "raijin-scans" | "phenix-scans" | "poseidon-scans" | "ortega-scans";

const importSourceLabels: Record<ImportSource, string> = {
  auto: "Auto",
  "anime-sama": "Anime-Sama",
  "raijin-scans": "Raijin Scans",
  "phenix-scans": "Phenix Scans",
  "poseidon-scans": "Poseidon Scans",
  "ortega-scans": "Ortega Scans",
};

const emptyForm = (): FormState => ({
  title: "",
  genre: genres[0],
  stars: 0,
  col: 0,
  cover: "",
  is_new: false,
  is_completed: false,
  is_paused: false,
  is_x_manhwa: false,
  chapters: [],
});

function SectionPanel({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="mb-3 rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-bold"
      >
        <span>
          {title}{" "}
          <span className="ml-1 text-xs font-normal text-muted-foreground">({count})</span>
        </span>
        <span className={`transition-transform ${open ? "rotate-90" : ""}`}>›</span>
      </button>
      {open && <div className="border-t border-border p-3">{children}</div>}
    </div>
  );
}

function MangaTable({
  items,
  emptyText,
  onImport,
  onEdit,
  onDelete,
  onToggleCompleted,
  onTogglePaused,
  onToggleX,
}: {
  items: Manga[];
  emptyText: string;
  onImport: (m: Manga) => void;
  onEdit: (m: Manga) => void;
  onDelete: (m: Manga) => void;
  onToggleCompleted: (m: Manga) => void;
  onTogglePaused: (m: Manga) => void;
  onToggleX: (m: Manga) => void;
}) {
  if (!items.length) {
    return <p className="p-4 text-center text-sm text-muted-foreground">{emptyText}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/30 text-left">
          <tr>
            <th className="p-3 w-16">Cover</th>
            <th className="p-3">Titre</th>
            <th className="p-3 w-24" title="Ne sera pas mis à jour automatiquement">Terminé</th>
            <th className="p-3 w-24" title="Visible dans l’espace premium X-Manhwa">X-Manhwa</th>
            <th className="p-3 w-24" title="Exclu des mises à jour (reprise plus tard)">En pause</th>
            <th className="p-3">Genre</th>
            <th className="p-3">Chap.</th>
            <th className="p-3">★</th>
            <th className="p-3">New</th>
            <th className="p-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((m) => (
            <tr key={m.id} className="border-t border-border">
              <td className="p-2">
                {m.cover ? (
                  <img
                    src={m.cover}
                    alt={`Couverture de ${m.title}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-16 w-11 rounded object-cover bg-surface-2"
                    onError={(e) => {
                      e.currentTarget.style.visibility = "hidden";
                    }}
                  />
                ) : (
                  <div className="h-16 w-11 rounded bg-surface-2" />
                )}
              </td>
              <td className="p-3 font-medium">{m.title}</td>
              <td className="p-3">
                <StatusToggle tone="pink" checked={m.is_completed} onChange={() => onToggleCompleted(m)} label={`Marquer ${m.title} comme terminé`} />
              </td>
              <td className="p-3">
                <StatusToggle tone="gold" checked={m.is_x_manhwa} onChange={() => onToggleX(m)} label={`Afficher ${m.title} dans X-Manhwa`} />
              </td>
              <td className="p-3">
                <StatusToggle tone="purple" checked={m.is_paused} onChange={() => onTogglePaused(m)} label={`Mettre ${m.title} en pause`} />
              </td>
              <td className="p-3 text-muted-foreground">{m.genre}</td>
              <td className="p-3">{m.chapters?.length ?? 0}</td>
              <td className="p-3">{m.stars}</td>
              <td className="p-3">{m.is_new ? "✓" : ""}</td>
              <td className="p-3">
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Importer les chapitres"
                    onClick={() => onImport(m)}
                  >
                    <DownloadCloud className="h-4 w-4 text-mv-pink" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onEdit(m)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onDelete(m)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Admin() {
  const { isAdmin, loading, user } = useAuth();
  const { data: library = [] } = useLibrary();
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState | null>(null);
  const [filter, setFilter] = useState("");
  const [bulk, setBulk] = useState("");

  // Auto-import scans state
  const [imp, setImp] = useState<{ manga: Manga; title: string; source: ImportSource } | null>(null);
  const [impBusy, setImpBusy] = useState(false);
  const [impProgress, setImpProgress] = useState<{ done: number; total: number } | null>(null);

  // Mise à jour globale
  const [bulkUpd, setBulkUpd] = useState<{ index: number; total: number; title: string } | null>(null);
  const [includeCompleted, setIncludeCompleted] = useState(false);
  // Aperçu de migration Phenix → source cible (sans modification)
  const [migratePreview, setMigratePreview] = useState<{
    source: "poseidon-scans" | "anime-sama";
    found: Array<{ id: string; title: string; chapters: number }>;
    notFound: string[];
  } | null>(null);
  const [migrateResult, setMigrateResult] = useState<{ label: string; ok: number; failed: string[] } | null>(null);

  // Planification
  const [schedOpen, setSchedOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [completedOpen, setCompletedOpen] = useState(false);
  const [pausedOpen, setPausedOpen] = useState(false);
  const [othersOpen, setOthersOpen] = useState(true);
  const [xOpen, setXOpen] = useState(false);
  const schedule = useQuery({ queryKey: ["update-schedule"], queryFn: () => getSchedule() });
  const runs = useQuery({ queryKey: ["update-runs"], queryFn: () => listRuns() });
  const [sched, setSched] = useState<{ enabled: boolean; hour_utc: number; include_completed: boolean; interval_hours: 6 | 12 | 24 } | null>(null);
  const schedState = sched ?? (schedule.data as NonNullable<typeof sched> | undefined) ?? { enabled: false, hour_utc: 3, include_completed: false, interval_hours: 24 };
  const saveSched = useMutation({
    mutationFn: async (s: { enabled: boolean; hour_utc: number; include_completed: boolean; interval_hours: 6 | 12 | 24 }) => {
      await saveSchedule({ data: s });
    },
    onSuccess: () => {
      toast.success("Planification enregistrée");
      qc.invalidateQueries({ queryKey: ["update-schedule"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const [openRun, setOpenRun] = useState<string | null>(null);
  const runNow = useMutation({
    mutationFn: async () => {
      // Avance l'exécution lot par lot jusqu'à la fin, onglet ouvert.
      for (let i = 0; i < 100; i++) {
        const r = await runUpdateStep();
        qc.invalidateQueries({ queryKey: ["update-runs"] });
        if (r.finished || r.skipped) return r;
      }
      return {};
    },
    onSuccess: () => toast.success("Mise à jour terminée"),
    onError: (e: Error) => toast.error(e.message),
  });

  // Importe les chapitres d'un manhwa depuis les sources et met à jour la fiche.
  const importChapters = async (
    manga: Manga,
    title: string,
    source: ImportSource,
    onProgress?: (done: number, total: number) => void,
  ) => {
    const detected = await detectChapterCount({ data: { title, source } });
    if (!detected.count || !detected.source) {
      throw new Error(detected.error ?? "Aucun scan trouvé");
    }
    const { count, source: resolved } = detected;
    const sourceTitle = detected.title;
    onProgress?.(0, count);
    const STEP = 20;
    const all: Array<{ urls: string[] }> = [];
    for (let start = 1; start <= count; start += STEP) {
      const end = Math.min(start + STEP - 1, count);
      const { chapters } = await probeChapterRange({ data: { title: sourceTitle, source: resolved, start, end } });
      for (const c of chapters) all.push({ urls: c.urls });
      onProgress?.(end, count);
    }
    const withPages = all.filter((c) => c.urls.length > 0);
    if (!withPages.length) throw new Error("Aucune page trouvée");
    await upsertManga({
      data: {
        id: manga.id,
        title: manga.title,
        genre: manga.genre,
        stars: Number(manga.stars) || 0,
        col: Number(manga.col) || 0,
        cover: manga.cover || null,
        is_new: manga.is_new,
        is_completed: manga.is_completed,
        is_paused: manga.is_paused,
        is_x_manhwa: manga.is_x_manhwa,
        chapters: withPages,
      },
    });
    return { chapters: withPages.length, pages: withPages.reduce((n, c) => n + c.urls.length, 0), source: resolved };
  };

  const runImport = async () => {
    if (!imp) return;
    const title = imp.title.trim();
    if (!title) return toast.error("Indique le titre ou l'URL source");
    setImpBusy(true);
    setImpProgress({ done: 0, total: 0 });
    try {
      const res = await importChapters(imp.manga, title, imp.source, (done, total) =>
        setImpProgress({ done, total }),
      );
      toast.success(`${res.chapters} chapitre(s) · ${res.pages} page(s) importés depuis ${importSourceLabels[res.source]}`);
      qc.invalidateQueries({ queryKey: ["library"] });
      setImp(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImpBusy(false);
      setImpProgress(null);
    }
  };

  const csvEscape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const downloadCsv = (filename: string, rows: string[][]) => {
    const csv = "﻿" + rows.map((r) => r.map(csvEscape).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Étape 1 : aperçu — sonde la source cible pour chaque manhwa Phenix,
  // sans rien modifier dans la bibliothèque.
  const runMigrate = async (source: "poseidon-scans" | "anime-sama") => {
    if (bulkUpd) return;
    const label = source === "anime-sama" ? "Anime-Sama" : "Poseidon Scans";
    setBulkUpd({ index: 0, total: 1, title: "Recherche des manhwas Phenix…" });
    let targets: Array<{ id: string; title: string }> = [];
    try {
      targets = (await listPhenixManga()).items;
    } catch (e) {
      setBulkUpd(null);
      return toast.error((e as Error).message);
    }
    if (!targets.length) {
      setBulkUpd(null);
      return toast.info("Aucun manhwa ne vient de Phenix Scans");
    }
    const found: Array<{ id: string; title: string; chapters: number }> = [];
    const notFound: string[] = [];
    for (let i = 0; i < targets.length; i += 4) {
      const slice = targets.slice(i, i + 4);
      setBulkUpd({ index: i, total: targets.length, title: `Aperçu : ${slice.map((m) => m.title).join(", ")}` });
      try {
        const { results } = await previewMigrationBatch({
          data: { ids: slice.map((m) => m.id), concurrency: 2, source },
        });
        for (const r of results) {
          if (r.found) found.push({ id: r.id, title: r.title, chapters: r.chapters });
          else notFound.push(r.title);
        }
      } catch {
        for (const m of slice) notFound.push(m.title);
      }
    }
    setBulkUpd(null);
    setMigratePreview({ source, found, notFound });
    toast.success(`Aperçu prêt : ${found.length} trouvé(s) sur ${label}, ${notFound.length} sans correspondance`);
  };

  // Étape 2 : après validation de l'aperçu, migre uniquement les trouvés.
  const confirmMigrate = async () => {
    const preview = migratePreview;
    if (!preview) return;
    setMigratePreview(null);
    const label = preview.source === "anime-sama" ? "Anime-Sama" : "Poseidon Scans";
    const targets = preview.found;
    if (!targets.length) return toast.info(`Aucun manhwa trouvé sur ${label}`);
    let ok = 0;
    const failed: string[] = [];
    for (let i = 0; i < targets.length; i += 2) {
      const slice = targets.slice(i, i + 2);
      setBulkUpd({ index: i, total: targets.length, title: slice.map((m) => m.title).join(", ") });
      try {
        const { results } = await updateMangaBatch({
          data: { ids: slice.map((m) => m.id), concurrency: 2, source: preview.source },
        });
        for (const r of results) r.ok ? ok++ : failed.push(r.title);
      } catch {
        for (const m of slice) failed.push(m.title);
      }
    }
    setBulkUpd(null);
    qc.invalidateQueries({ queryKey: ["library"] });
    setMigrateResult({ label, ok, failed });
  };

  const runUpdateAll = async () => {
    if (!library.length || bulkUpd) return;
    const targets = (includeCompleted ? library : library.filter((m) => !m.is_completed)).filter(
      (m) => !m.is_paused,
    );
    const skipped = library.length - targets.length;
    if (!targets.length) return toast.info("Tous les manhwas sont marqués terminés");
    if (
      !confirm(
        `Mettre à jour les chapitres de ${targets.length} manhwa(s)${skipped ? ` (${skipped} terminé(s)/en pause ignoré(s))` : ""} ? Cela peut prendre plusieurs minutes.`,
      )
    )
      return;
    const BATCH = 3;
    let ok = 0;
    let done = 0;
    const failed: string[] = [];
    for (let i = 0; i < targets.length; i += BATCH) {
      const slice = targets.slice(i, i + BATCH);
      setBulkUpd({ index: done, total: targets.length, title: slice.map((m) => m.title).join(", ") });
      try {
        const { results } = await updateMangaBatch({
          data: { ids: slice.map((m) => m.id), concurrency: 2 },
        });
        for (const r of results) {
          if (r.ok) ok++;
          else failed.push(r.title);
        }
      } catch {
        for (const m of slice) failed.push(m.title);
      }
      done += slice.length;
      setBulkUpd({ index: done, total: targets.length, title: slice.map((m) => m.title).join(", ") });
    }
    setBulkUpd(null);
    qc.invalidateQueries({ queryKey: ["library"] });
    try {
      await recordRun({
        data: {
          total: targets.length,
          succeeded: ok,
          failed: failed.length,
          include_completed: includeCompleted,
          failures: failed.slice(0, 50),
        },
      });
      qc.invalidateQueries({ queryKey: ["update-runs"] });
    } catch {
      /* le journal ne doit pas bloquer la mise à jour */
    }
    if (failed.length) {
      toast.warning(`${ok} mis à jour · ${failed.length} échec(s) : ${failed.slice(0, 5).join(", ")}${failed.length > 5 ? "…" : ""}`);
    } else {
      toast.success(`${ok} manhwa(s) mis à jour`);
    }
  };




  const save = useMutation({
    mutationFn: async (f: FormState) => {
      if (!f.title.trim()) throw new Error("Titre requis");
      await upsertManga({
        data: {
          id: f.id,
          title: f.title.trim(),
          genre: f.genre,
          stars: Number(f.stars) || 0,
          col: Number(f.col) || 0,
          cover: f.cover.trim() || null,
          is_new: f.is_new,
          is_completed: f.is_completed,
          is_paused: f.is_paused,
          is_x_manhwa: f.is_x_manhwa,
          chapters: f.chapters,
        },
      });
    },
    onSuccess: () => {
      toast.success("Enregistré");
      qc.invalidateQueries({ queryKey: ["library"] });
      setForm(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      await deleteManga({ data: { id } });
    },
    onSuccess: () => {
      toast.success("Supprimé");
      qc.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleCompleted = useMutation({
    mutationFn: async (m: Manga) => {
      await setMangaCompleted({ data: { id: m.id, is_completed: !m.is_completed } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["library"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const togglePaused = useMutation({
    mutationFn: async (m: Manga) => {
      await setMangaPaused({ data: { id: m.id, is_paused: !m.is_paused } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["library"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleX = useMutation({
    mutationFn: async (m: Manga) => {
      await setMangaX({ data: { id: m.id, is_x_manhwa: !m.is_x_manhwa } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["library"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const filtered = useMemo(() => {
    const q = filter.toLowerCase();
    return library.filter((m) => !q || m.title.toLowerCase().includes(q));
  }, [library, filter]);

  const completed = useMemo(() => filtered.filter((m) => m.is_completed), [filtered]);
  const paused = useMemo(() => filtered.filter((m) => !m.is_completed && m.is_paused), [filtered]);
  const xItems = useMemo(() => filtered.filter((m) => m.is_x_manhwa), [filtered]);
  const others = useMemo(() => filtered.filter((m) => !m.is_completed && !m.is_paused && !m.is_x_manhwa), [filtered]);

  if (loading) return <div className="p-8 text-center text-muted-foreground">Chargement…</div>;
  if (!user)
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Connecte-toi pour accéder à l'admin.</p>
        <Link to="/login" className="mt-3 inline-block text-[var(--mv-pink)] underline">
          Se connecter
        </Link>
      </div>
    );
  if (!isAdmin)
    return (
      <div className="p-8 text-center">
        <h1 className="text-xl font-black">Accès refusé</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Cette page est réservée aux administrateurs. Demande à un admin de t'attribuer le rôle.
        </p>
      </div>
    );

  const openNew = () => setForm(emptyForm());
  const openEdit = async (m: Manga) => {
    // Les chapitres ne sont plus dans la liste : on les charge à la demande
    const { supabase } = await import("@/integrations/supabase/client");
    const { data } = await supabase
      .from("library")
      .select("chapters")
      .eq("id", m.id)
      .maybeSingle();
    const loaded = (data?.chapters ?? []) as unknown as Array<{ urls?: string[] }>;
    setForm({
      id: m.id,
      title: m.title,
      genre: m.genre,
      stars: m.stars,
      col: m.col,
      cover: m.cover ?? "",
      is_new: m.is_new,
      is_completed: m.is_completed,
      is_paused: m.is_paused,
      is_x_manhwa: m.is_x_manhwa,
      chapters: loaded.map((c) => ({ urls: c.urls ?? [] })),
    });
  };


  const applyBulk = () => {
    if (!form) return;
    const lines = bulk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return toast.error("Aucun contenu");

    // Regex pour détecter "chapitre 1", "chapter 12", "ch.3", "ch 4", "épisode 2"...
    // Détecte "Chapitre 1", "=== Chapitre 1 ===", "## Ch.2", "[Episode 3]"...
    const chapterHeader = /(?:^|[^a-z0-9])(?:chap(?:itre|ter)?|ch|épisode|episode|ep)\b[\s.:#-]*\d+/i;
    const isUrl = (s: string) => /^https?:\/\//i.test(s);

    const chapters: Array<{ urls: string[] }> = [];
    let current: { urls: string[] } | null = null;
    let hasHeader = false;

    for (const line of lines) {
      if (chapterHeader.test(line)) {
        hasHeader = true;
        current = { urls: [] };
        chapters.push(current);
      } else if (isUrl(line)) {
        if (!current) {
          current = { urls: [] };
          chapters.push(current);
        }
        current.urls.push(line);
      }
    }

    // Si aucun en-tête de chapitre détecté → fallback : 1 URL = 1 chapitre
    const finalChapters = hasHeader
      ? chapters.filter((c) => c.urls.length > 0)
      : lines.filter(isUrl).map((u) => ({ urls: [u] }));

    if (!finalChapters.length) return toast.error("Aucune URL trouvée");

    setForm({ ...form, chapters: [...form.chapters, ...finalChapters] });
    setBulk("");
    const totalPages = finalChapters.reduce((n, c) => n + c.urls.length, 0);
    toast.success(`${finalChapters.length} chapitre(s) · ${totalPages} page(s) ajoutés`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black">🛠 Admin — Catalogue</h1>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--mv-pink)]"
              checked={includeCompleted}
              onChange={(e) => setIncludeCompleted(e.target.checked)}
            />
            Inclure les manhwas terminés
          </label>
          <Button variant="outline" onClick={runUpdateAll} disabled={!!bulkUpd} className="gap-1">
            <DownloadCloud className="h-4 w-4" />
            {bulkUpd ? "Mise à jour…" : "Tout mettre à jour"}
          </Button>
          <Button variant="outline" onClick={() => runMigrate("poseidon-scans")} disabled={!!bulkUpd} className="gap-1">
            <DownloadCloud className="h-4 w-4" />
            Phenix → Poseidon
          </Button>
          <Button variant="outline" onClick={() => runMigrate("anime-sama")} disabled={!!bulkUpd} className="gap-1">
            <DownloadCloud className="h-4 w-4" />
            Phenix → Anime-Sama
          </Button>
          <Button onClick={openNew} className="gap-1">
            <Plus className="h-4 w-4" /> Nouveau manhwa
          </Button>
        </div>
      </div>

      {migratePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setMigratePreview(null)}>
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-card p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 text-lg font-bold">
              Aperçu — Phenix → {migratePreview.source === "anime-sama" ? "Anime-Sama" : "Poseidon Scans"}
            </h2>
            <p className="mb-3 text-sm text-muted-foreground">
              Rien n'a été modifié. {migratePreview.found.length} trouvé(s) · {migratePreview.notFound.length} sans correspondance.
            </p>
            {migratePreview.found.length > 0 && (
              <div className="mb-3">
                <h3 className="mb-1 text-xs font-semibold text-green-400">✅ Trouvés ({migratePreview.found.length})</h3>
                <ul className="max-h-40 space-y-0.5 overflow-y-auto rounded-md border border-border p-2 text-xs">
                  {migratePreview.found.map((m) => (
                    <li key={m.id}>{m.title} <span className="text-muted-foreground">({m.chapters} ch.)</span></li>
                  ))}
                </ul>
              </div>
            )}
            {migratePreview.notFound.length > 0 && (
              <div className="mb-3">
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-red-400">❌ Sans correspondance ({migratePreview.notFound.length})</h3>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    onClick={() =>
                      downloadCsv("introuvables.csv", [["Titre"], ...migratePreview.notFound.map((t) => [t])])
                    }
                  >
                    <DownloadCloud className="h-3 w-3" /> Export CSV
                  </Button>
                </div>
                <ul className="max-h-40 space-y-0.5 overflow-y-auto rounded-md border border-border p-2 text-xs">
                  {migratePreview.notFound.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setMigratePreview(null)}>Annuler</Button>
              <Button onClick={confirmMigrate} disabled={!migratePreview.found.length}>
                Migrer les {migratePreview.found.length} trouvé(s)
              </Button>
            </div>
          </div>
        </div>
      )}

      {migrateResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setMigrateResult(null)}>
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-card p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 text-lg font-bold">Résultat — migration vers {migrateResult.label}</h2>
            <p className="mb-3 text-sm text-muted-foreground">
              {migrateResult.ok} migré(s) · {migrateResult.failed.length} échec(s)
            </p>
            {migrateResult.failed.length > 0 && (
              <div className="mb-3">
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-red-400">❌ Introuvables / échecs ({migrateResult.failed.length})</h3>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    onClick={() =>
                      downloadCsv("introuvables.csv", [["Titre"], ...migrateResult.failed.map((t) => [t])])
                    }
                  >
                    <DownloadCloud className="h-3 w-3" /> Export CSV
                  </Button>
                </div>
                <ul className="max-h-48 space-y-0.5 overflow-y-auto rounded-md border border-border p-2 text-xs">
                  {migrateResult.failed.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setMigrateResult(null)}>Fermer</Button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 rounded-lg border border-border bg-card">
        <button
          type="button"
          onClick={() => setSchedOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-bold"
        >
          <span>⏰ Mise à jour auto</span>
          <span className={`transition-transform ${schedOpen ? "rotate-90" : ""}`}>›</span>
        </button>
        {schedOpen && (
          <div className="grid gap-4 border-t border-border p-4 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-semibold text-muted-foreground">Planification</h3>
              <div className="space-y-2 text-sm">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--mv-pink)]"
                    checked={schedState.enabled}
                    onChange={(e) => setSched({ ...schedState, enabled: e.target.checked })}
                  />
                  Activer la mise à jour automatique
                </label>
                <label className="flex items-center gap-2">
                  <span className="text-muted-foreground">Fréquence</span>
                  <select
                    className="rounded-md border border-border bg-background px-2 py-1"
                    value={schedState.interval_hours}
                    onChange={(e) => setSched({ ...schedState, interval_hours: Number(e.target.value) as 6 | 12 | 24 })}
                  >
                    <option value={6}>Toutes les 6 h</option>
                    <option value={12}>Toutes les 12 h</option>
                    <option value={24}>Une fois par jour</option>
                  </select>
                </label>
                <label className={`flex items-center gap-2 ${schedState.interval_hours < 24 ? "opacity-50" : ""}`}>
                  <span className="text-muted-foreground">Heure (UTC)</span>
                  <select
                    className="rounded-md border border-border bg-background px-2 py-1"
                    value={schedState.hour_utc}
                    disabled={schedState.interval_hours < 24}
                    onChange={(e) => setSched({ ...schedState, hour_utc: Number(e.target.value) })}
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, "0")}:00
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--mv-pink)]"
                    checked={schedState.include_completed}
                    onChange={(e) => setSched({ ...schedState, include_completed: e.target.checked })}
                  />
                  Inclure les manhwas terminés
                </label>
                <Button size="sm" onClick={() => saveSched.mutate(schedState)} disabled={saveSched.isPending}>
                  Enregistrer
                </Button>
                <Button size="sm" variant="secondary" className="ml-2" onClick={() => runNow.mutate()} disabled={runNow.isPending}>
                  {runNow.isPending ? "Mise à jour en cours…" : "Lancer maintenant"}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Seuls les nouveaux chapitres sont téléchargés. Si un site bloque, les autres sources sont essayées.
                </p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold text-muted-foreground">Journal des exécutions</h3>
              {!runs.data?.length ? (
                <p className="text-xs text-muted-foreground">Aucune exécution pour le moment.</p>
              ) : (
                <ul className="max-h-48 space-y-1 overflow-auto text-xs">
                  {runs.data.map((r) => (
                    <li key={r.id} className="rounded bg-surface-2 px-2 py-1">
                      <button
                        type="button"
                        className="flex w-full justify-between gap-2 text-left"
                        onClick={() => setOpenRun(openRun === r.id ? null : r.id)}
                      >
                        <span className="truncate">
                          {new Date(r.started_at).toLocaleString("fr-FR")} ·{" "}
                          {r.trigger === "scheduled" ? "auto" : "manuel"}
                          {r.status === "running" ? ` · en cours ${r.cursor}/${r.total}` : ""}
                        </span>
                        <span className={r.failed ? "text-amber-500" : "text-emerald-500"}>
                          +{r.new_chapters ?? 0} ch. · {r.succeeded}/{r.total} ok
                        </span>
                      </button>
                      {openRun === r.id && (
                        <ul className="mt-1 space-y-0.5 border-t border-border pt-1">
                          {(r.details ?? []).length === 0 && <li className="text-muted-foreground">Rien de nouveau.</li>}
                          {(r.details ?? []).map((d, i) => (
                            <li key={i} className={d.ok ? "text-emerald-500" : "text-amber-500"}>
                              {d.title} — {d.ok ? `+${d.added ?? 0} chapitre(s)` : d.error ?? "échec"}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>



      <div className="mb-6 rounded-lg border border-border bg-card">
        <button
          type="button"
          onClick={() => setCatalogOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-bold"
        >
          <span>🌐 Catalogue des sites</span>
          <span className={`transition-transform ${catalogOpen ? "rotate-90" : ""}`}>›</span>
        </button>
        {catalogOpen && (
          <div className="border-t border-border p-4">
            <CatalogBrowser />
          </div>
        )}
      </div>

      <PremiumUsers />
      <LibraryExport />
      <CoverMirror />
      <PoseidonRepair />
      <XRepair />

      {bulkUpd && (
        <div className="mb-4 rounded-lg border border-border bg-card p-3">
          <div className="mb-1 flex justify-between text-xs text-muted-foreground">
            <span className="truncate">
              {bulkUpd.index}/{bulkUpd.total} · {bulkUpd.title}
            </span>
            <span>{Math.round((bulkUpd.index / bulkUpd.total) * 100)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full bg-brand-gradient transition-all"
              style={{ width: `${(bulkUpd.index / bulkUpd.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      <Input
        placeholder="Rechercher…"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        className="mb-4 max-w-sm"
      />


      {[
        {
          key: "completed",
          title: "✅ Terminé",
          items: completed,
          open: completedOpen,
          setOpen: setCompletedOpen,
          empty: "Aucun manhwa terminé.",
        },
        {
          key: "paused",
          title: "⏸️ En pause",
          items: paused,
          open: pausedOpen,
          setOpen: setPausedOpen,
          empty: "Aucun manhwa en pause.",
        },
        {
          key: "x",
          title: "👑 X-Manhwa",
          items: xItems,
          open: xOpen,
          setOpen: setXOpen,
          empty: "Aucun manhwa classé X-Manhwa.",
        },
        {
          key: "others",
          title: "⚪ Sans statut",
          items: others,
          open: othersOpen,
          setOpen: setOthersOpen,
          empty: "Aucun manhwa.",
        },
      ].map((s) => (
        <SectionPanel
          key={s.key}
          title={s.title}
          count={s.items.length}
          open={s.open}
          onToggle={() => s.setOpen((v) => !v)}
        >
          <MangaTable
            items={s.items}
            emptyText={s.empty}
            onImport={(m) => setImp({ manga: m, title: m.title, source: "auto" })}
            onEdit={openEdit}
            onDelete={(m) => {
              if (confirm(`Supprimer "${m.title}" ?`)) del.mutate(m.id);
            }}
            onToggleCompleted={(m) => toggleCompleted.mutate(m)}
            onTogglePaused={(m) => togglePaused.mutate(m)}
            onToggleX={(m) => toggleX.mutate(m)}
          />
        </SectionPanel>
      ))}

      {form && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4"
          onClick={() => setForm(null)}
        >
          <div
            className="my-8 w-full max-w-2xl rounded-xl border border-border bg-card p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-black">
                {form.id ? "Éditer" : "Nouveau"} manhwa
              </h2>
              <button
                onClick={() => setForm(null)}
                className="rounded p-1 hover:bg-muted"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm sm:col-span-2">
                <span className="mb-1 block text-muted-foreground">Titre</span>
                <Input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
                {form.title && (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    slug: {slugify(form.title)}
                  </span>
                )}
              </label>

              <label className="text-sm">
                <span className="mb-1 block text-muted-foreground">Genre</span>
                <select
                  className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  value={form.genre}
                  onChange={(e) => setForm({ ...form, genre: e.target.value })}
                >
                  {genres.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm transition hover:bg-muted/40 self-end">
                  <StatusToggle tone="pink" checked={form.is_completed} onChange={() => setForm({ ...form, is_completed: !form.is_completed })} label="Terminé (exclu des mises à jour)" />
                  <span className="font-medium">Terminé (exclu des mises à jour)</span>
                </label>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm transition hover:bg-muted/40">
                  <StatusToggle tone="purple" checked={form.is_paused} onChange={() => setForm({ ...form, is_paused: !form.is_paused })} label="En pause (exclu des mises à jour)" />
                  <span className="font-medium">En pause (exclu des mises à jour)</span>
                </label>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm transition hover:bg-muted/40">
                  <StatusToggle tone="gold" checked={form.is_x_manhwa} onChange={() => setForm({ ...form, is_x_manhwa: !form.is_x_manhwa })} label="Afficher dans X-Manhwa" />
                  <span className="font-medium">Afficher dans X-Manhwa</span>
                </label>

              <label className="text-sm">
                <span className="mb-1 block text-muted-foreground">Couleur (col 0-7)</span>
                <Input
                  type="number"
                  min={0}
                  max={7}
                  value={form.col}
                  onChange={(e) => setForm({ ...form, col: Number(e.target.value) })}
                />
              </label>

              <label className="text-sm">
                <span className="mb-1 block text-muted-foreground">Note ★</span>
                <Input
                  type="number"
                  step="0.1"
                  min={0}
                  max={10}
                  value={form.stars}
                  onChange={(e) => setForm({ ...form, stars: Number(e.target.value) })}
                />
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.is_new}
                  onChange={(e) => setForm({ ...form, is_new: e.target.checked })}
                />
                Nouveauté
              </label>

              <label className="text-sm sm:col-span-2">
                <span className="mb-1 block text-muted-foreground">URL de couverture</span>
                <Input
                  value={form.cover}
                  onChange={(e) => setForm({ ...form, cover: e.target.value })}
                  placeholder="https://…"
                />
              </label>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  Chapitres ({form.chapters.length})
                </h3>
              </div>

              <div className="mb-3 rounded-md border border-dashed border-border p-3">
                <p className="mb-1 text-xs text-muted-foreground">
                  Import groupé : colle ton texte. Les lignes "Chapitre 1", "Ch.2", "Episode 3"… créent un nouveau chapitre, et toutes les URLs qui suivent deviennent ses pages.
                </p>
                <textarea
                  className="h-40 w-full resize-y rounded-md border border-input bg-transparent p-2 text-xs font-mono"
                  value={bulk}
                  onChange={(e) => setBulk(e.target.value)}
                  placeholder={"Chapitre 1\nhttps://.../p1.jpg\nhttps://.../p2.jpg\n\nChapitre 2\nhttps://.../p1.jpg"}
                />
                <Button size="sm" variant="outline" className="mt-2 gap-1" onClick={applyBulk}>
                  <Upload className="h-3 w-3" /> Ajouter au bas
                </Button>
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto">
                {form.chapters.map((c, i) => (
                  <div key={i} className="rounded-md border border-border p-2">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-bold">Chapitre {i + 1} · {c.urls.length} page(s)</span>
                      <button
                        onClick={() =>
                          setForm({
                            ...form,
                            chapters: form.chapters.filter((_, j) => j !== i),
                          })
                        }
                        className="rounded p-1 hover:bg-muted"
                        aria-label="Supprimer le chapitre"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <textarea
                      className="h-20 w-full resize-y rounded border border-input bg-transparent p-1.5 text-[11px] font-mono"
                      value={c.urls.join("\n")}
                      onChange={(e) => {
                        const next = [...form.chapters];
                        next[i] = {
                          urls: e.target.value.split(/\r?\n/).map((u) => u.trim()).filter(Boolean),
                        };
                        setForm({ ...form, chapters: next });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setForm(null)}>
                Annuler
              </Button>
              <Button onClick={() => save.mutate(form)} disabled={save.isPending}>
                {save.isPending ? "Enregistrement…" : "Enregistrer"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {imp && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4"
          onClick={() => !impBusy && setImp(null)}
        >
          <div
            className="my-8 w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-black">Import auto — scans</h2>
              <button
                onClick={() => !impBusy && setImp(null)}
                className="rounded p-1 hover:bg-muted disabled:opacity-50"
                disabled={impBusy}
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-3 text-xs text-muted-foreground">
              Le mode auto essaie d'abord Anime-Sama, puis Phenix Scans, Poseidon Scans, puis Raijin Scans. Tu peux aussi choisir un site précis.
            </p>

            <label className="mb-3 block text-sm">
              <span className="mb-1 block text-muted-foreground">Source</span>
              <select
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                value={imp.source}
                disabled={impBusy}
                onChange={(e) => setImp({ ...imp, source: e.target.value as ImportSource })}
              >
                <option value="auto">Auto : Anime-Sama, Phenix, Poseidon, Ortega puis Raijin</option>
                <option value="anime-sama">Site 1 : Anime-Sama</option>
                <option value="phenix-scans">Site 2 : Phenix Scans</option>
                <option value="poseidon-scans">Site 3 : Poseidon Scans</option>
                <option value="ortega-scans">Site 5 : Ortega Scans</option>
                <option value="raijin-scans">Site 4 : Raijin Scans (souvent bloqué)</option>
              </select>
            </label>

            <label className="text-sm">
              <span className="mb-1 block text-muted-foreground">Titre ou URL source</span>
              <Input
                value={imp.title}
                disabled={impBusy}
                onChange={(e) => setImp({ ...imp, title: e.target.value })}
              />
            </label>

            {impProgress && (
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>
                    {impProgress.total
                      ? `Chapitre ${impProgress.done}/${impProgress.total}`
                      : "Détection des chapitres…"}
                  </span>
                  {impProgress.total > 0 && (
                    <span>{Math.round((impProgress.done / impProgress.total) * 100)}%</span>
                  )}
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className="h-full bg-brand-gradient transition-all"
                    style={{
                      width: impProgress.total
                        ? `${(impProgress.done / impProgress.total) * 100}%`
                        : "30%",
                    }}
                  />
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setImp(null)} disabled={impBusy}>
                Annuler
              </Button>
              <Button onClick={runImport} disabled={impBusy} className="gap-1">
                <DownloadCloud className="h-4 w-4" />
                {impBusy ? "Import en cours…" : "Importer"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

}

const TONES: Record<string, string> = {
  pink: "border-mv-pink bg-mv-pink",
  gold: "border-mv-gold bg-mv-gold",
  purple: "border-mv-purple bg-mv-purple",
};

function StatusToggle({ checked, onChange, label, tone }: { checked: boolean; onChange: () => void; label: string; tone: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onChange();
      }}
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 transition-all hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        checked ? `${TONES[tone] ?? TONES.pink} text-primary-foreground shadow-md` : "border-muted-foreground/40 bg-transparent hover:border-foreground"
      }`}
    >
      {checked && (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 8.5l3 3 7-7" />
        </svg>
      )}
    </button>
  );
}
