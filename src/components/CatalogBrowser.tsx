import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { browseCatalog, importCatalogEntry } from "@/lib/catalog.functions";
import { genres } from "@/lib/mv";
import { useLibrary } from "@/hooks/use-library";
import {
  addCustomSource,
  browseCustomSource,
  deleteCustomSource,
  getCustomChapters,
  getCustomPages,
  listCustomSources,
  saveCustomEntry,
} from "@/lib/custom-source.functions";

type Builtin = "phenix-scans" | "poseidon-scans";
/** Source intégrée ou `custom:<id>` pour un site ajouté par l'admin. */
type Source = string;
type Entry = { source: string; title: string; slug: string; cover: string; url: string; genres: string[] };

const sourceLabels: Record<Builtin, string> = {
  "phenix-scans": "Phenix Scans",
  "poseidon-scans": "Poseidon Scans",
};

/** Normalise un titre pour comparer catalogue et bibliothèque. */
const normTitle = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();


/** Couverture avec repli visuel si l'image est bloquée ou absente. */
function CatalogCover({ src, title }: { src: string; title: string }) {
  const [broken, setBroken] = useState(!src);
  if (broken) {
    return (
      <div className="flex h-40 w-full items-center justify-center bg-surface-2 p-2 text-center text-[11px] font-bold text-muted-foreground">
        {title}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={`Couverture de ${title}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="h-40 w-full bg-surface-2 object-cover"
      onError={() => setBroken(true)}
    />
  );
}

/** Parcourt le catalogue d'une source et importe les titres cochés. */
export function CatalogBrowser() {
  const qc = useQueryClient();
  const [source, setSource] = useState<Source>("phenix-scans");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState<string>(genres[0] as string);
  const [filterGenre, setFilterGenre] = useState<string>("");
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<{ done: number; total: number; title: string } | null>(null);

  const { data: lib = [] } = useLibrary();
  const existing = new Set(lib.map((m) => normTitle(m.title)));

  const [addOpen, setAddOpen] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [newName, setNewName] = useState("");
  const customs = useQuery({ queryKey: ["custom-sources"], queryFn: () => listCustomSources() });
  const isCustom = source.startsWith("custom:");
  const customId = isCustom ? source.slice(7) : "";

  const addSource = useMutation({
    mutationFn: () => addCustomSource({ data: { url: newUrl, name: newName } }),
    onSuccess: async (r) => {
      toast.success(`Source « ${r.name} » ajoutée (${r.found} titres détectés)`);
      setNewUrl("");
      setNewName("");
      setAddOpen(false);
      const list = await qc.fetchQuery({ queryKey: ["custom-sources"], queryFn: () => listCustomSources() });
      const created = list.find((c) => c.name === r.name);
      if (created) {
        setSource(`custom:${created.id}`);
        setPage(1);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeSource = useMutation({
    mutationFn: () => deleteCustomSource({ data: { id: customId } }),
    onSuccess: () => {
      toast.success("Source supprimée");
      setSource("phenix-scans");
      qc.invalidateQueries({ queryKey: ["custom-sources"] });
    },
  });

  const catalog = useQuery({
    queryKey: ["catalog", source, page, search, filterGenre],
    queryFn: async (): Promise<{ entries: Entry[]; totalPages: number; availableGenres: string[] }> => {
      if (isCustom) {
        const r = await browseCustomSource({ data: { id: customId, page, search } });
        return {
          entries: r.entries.map((e) => ({ ...e, source, genres: [] })),
          totalPages: r.totalPages,
          availableGenres: [],
        };
      }
      return browseCatalog({ data: { source: source as Builtin, page, search, genre: filterGenre } });
    },
    staleTime: 5 * 60 * 1000,
  });

  const sourceGenres = catalog.data?.availableGenres ?? [];
  // Le genre à l'import propose les mêmes thèmes que le filtre de la source
  const importGenres = sourceGenres.length ? sourceGenres : (genres as readonly string[]);
  const entries = (catalog.data?.entries ?? []).filter((e) => !existing.has(normTitle(e.title)));

  const selected = entries.filter((e) => picked[`${e.source}:${e.slug}`]);

  // Le genre à l'import doit toujours exister dans la liste proposée
  useEffect(() => {
    if (importGenres.length && !importGenres.includes(genre)) {
      setGenre(filterGenre && importGenres.includes(filterGenre) ? filterGenre : importGenres[0]!);
    }
  }, [importGenres, genre, filterGenre]);

  // Suivre le filtre de genre choisi par l'utilisateur
  useEffect(() => {
    if (filterGenre) setGenre(filterGenre);
  }, [filterGenre]);


  const runImport = useMutation({
    mutationFn: async () => {
      let ok = 0;
      const failed: string[] = [];
      for (const [i, e] of selected.entries()) {
        setProgress({ done: i, total: selected.length, title: e.title });
        try {
          if (e.source.startsWith("custom:")) {
            const chapUrls = await getCustomChapters({ data: { url: e.url } });
            if (!chapUrls.length) throw new Error("aucun chapitre");
            const chapters: Array<{ urls: string[] }> = [];
            for (let k = 0; k < chapUrls.length; k += 6) {
              setProgress({ done: i, total: selected.length, title: `${e.title} · ch. ${k + 1}/${chapUrls.length}` });
              const pages = await getCustomPages({ data: { urls: chapUrls.slice(k, k + 6) } });
              for (const p of pages) if (p.length) chapters.push({ urls: p });
            }
            if (!chapters.length) throw new Error("aucune page");
            await saveCustomEntry({ data: { title: e.title, cover: e.cover, genre, chapters } });
            ok++;
            continue;
          }
          await importCatalogEntry({
            data: {
              source: e.source as Builtin,
              slug: e.slug,
              title: e.title,
              cover: e.cover,
              genre,
            },
          });
          ok++;
        } catch (err) {
          failed.push(`${e.title} (${(err as Error).message})`);
        }
      }
      setProgress(null);
      return { ok, failed };
    },
    onSuccess: ({ ok, failed }) => {
      qc.invalidateQueries({ queryKey: ["library"] });
      setPicked({});
      if (failed.length) toast.warning(`${ok} importé(s) · ${failed.length} échec(s) : ${failed.slice(0, 3).join(", ")}`);
      else toast.success(`${ok} manhwa(s) importé(s)`);
    },
    onError: (e: Error) => {
      setProgress(null);
      toast.error(e.message);
    },
  });

  return (
    <div className="mb-6 rounded-lg border border-border bg-card p-4">
      <h2 className="mb-3 text-sm font-black uppercase tracking-wider">🌐 Catalogue des sites</h2>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select
          value={source}
          onChange={(e) => {
            setSource(e.target.value as Source);
            setPage(1);
            setPicked({});
            setFilterGenre("");
          }}
          className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
        >
          {(Object.keys(sourceLabels) as Builtin[]).map((s) => (
            <option key={s} value={s}>
              {sourceLabels[s]}
            </option>
          ))}
          {(customs.data ?? []).map((c) => (
            <option key={c.id} value={`custom:${c.id}`}>
              {c.name}
            </option>
          ))}
        </select>
        <Button size="sm" variant="outline" onClick={() => setAddOpen((v) => !v)}>
          ➕ Ajouter une source
        </Button>
        {isCustom && (
          <Button
            size="sm"
            variant="ghost"
            disabled={removeSource.isPending}
            onClick={() => confirm("Supprimer cette source ?") && removeSource.mutate()}
          >
            🗑️
          </Button>
        )}
        <Input
          placeholder="Filtrer par titre…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="max-w-xs"
        />
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Filtrer par genre :
          <select
            value={filterGenre}
            onChange={(e) => {
              setFilterGenre(e.target.value);
              setPage(1);
            }}

            disabled={!sourceGenres.length}
            className="rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground disabled:opacity-50"
            title={
              sourceGenres.length
                ? "Filtre les titres du catalogue selon leur genre réel"
                : "Cette source ne fournit pas de genres"
            }
          >
            <option value="">Tous les genres</option>
            {sourceGenres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Genre à l'import :
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className="rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground"
            title="Genre attribué aux titres importés (les sites ne fournissent pas de genre)"
          >
            {importGenres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>

        <Button
          size="sm"
          disabled={!selected.length || runImport.isPending}
          onClick={() => runImport.mutate()}
        >
          Importer ({selected.length})
        </Button>
      </div>

      {addOpen && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface-2 p-3">
          <Input
            placeholder="URL du site (ex : https://site-de-scans.com)"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            className="min-w-[260px] flex-1"
          />
          <Input
            placeholder="Nom (optionnel)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="max-w-[180px]"
          />
          <Button size="sm" disabled={!newUrl || addSource.isPending} onClick={() => addSource.mutate()}>
            {addSource.isPending ? "Analyse du site…" : "Ajouter"}
          </Button>
          <p className="w-full text-[11px] text-muted-foreground">
            Fonctionne avec la plupart des sites de scans (thème WordPress « Madara »). Les sites très protégés peuvent être refusés.
          </p>
        </div>
      )}

      {progress && (
        <div className="mb-3">
          <div className="mb-1 flex justify-between text-xs text-muted-foreground">
            <span className="truncate">
              {progress.done + 1}/{progress.total} · {progress.title}
            </span>
            <span>{Math.round((progress.done / progress.total) * 100)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full bg-brand-gradient transition-all"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {catalog.isLoading ? (
        <p className="text-xs text-muted-foreground">Chargement du catalogue…</p>
      ) : catalog.isError ? (
        <p className="text-xs text-destructive">{(catalog.error as Error).message}</p>
      ) : !entries.length ? (
        <p className="text-xs text-muted-foreground">Aucun titre trouvé.</p>
      ) : (
        <div className="grid max-h-[420px] grid-cols-2 gap-3 overflow-auto sm:grid-cols-4 lg:grid-cols-6">
          {entries.map((e) => {
            const key = `${e.source}:${e.slug}`;
            const on = !!picked[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setPicked((p) => ({ ...p, [key]: !on }))}
                className={`overflow-hidden rounded-lg border text-left transition ${on ? "border-[var(--mv-pink)] ring-2 ring-[var(--mv-pink)]" : "border-border"}`}
              >
                <CatalogCover src={e.cover} title={e.title} />
                <span className="block truncate px-2 pt-1.5 text-xs">{e.title}</span>
                <span className="block truncate px-2 pb-1.5 text-[10px] text-muted-foreground">
                  {(e.genres.length ? e.genres.slice(0, 3) : [filterGenre || genre]).join(" · ")}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2 text-xs">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          Précédent
        </Button>
        <span className="text-muted-foreground">
          Page {page}
          {catalog.data?.totalPages ? ` / ${catalog.data.totalPages}` : ""}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={!!catalog.data && page >= (catalog.data.totalPages ?? 1)}
          onClick={() => setPage((p) => p + 1)}
        >
          Suivant
        </Button>
      </div>
    </div>
  );
}
