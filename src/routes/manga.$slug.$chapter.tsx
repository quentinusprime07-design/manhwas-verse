import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useLibrary, useSaveProgress } from "@/hooks/use-library";
import { slugify } from "@/lib/mv";

export const Route = createFileRoute("/manga/$slug/$chapter")({
  component: Reader,
});

function Reader() {
  const { slug, chapter } = Route.useParams();
  const idx = Math.max(0, parseInt(chapter) - 1);
  const { data: lib = [] } = useLibrary();
  const manga = lib.find((m) => slugify(m.title) === slug) ?? null;
  const save = useSaveProgress();

  const chapters = (manga?.chapters as Array<{ urls?: string[] }>) ?? [];
  const ch = chapters[idx];
  const urls = ch?.urls ?? [];

  const [loadedCount, setLoadedCount] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (manga) save.mutate({ mangaId: manga.id, chapterIndex: idx });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manga?.id, idx]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setLoadedCount(0);
    setReady(false);
  }, [idx, slug]);

  // Précharger toutes les images du chapitre avant l'affichage
  useEffect(() => {
    if (!urls.length) return;
    let cancelled = false;
    let done = 0;
    const imgs: HTMLImageElement[] = urls.map((u) => {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      const tick = () => {
        if (cancelled) return;
        done += 1;
        setLoadedCount(done);
        if (done >= urls.length) setReady(true);
      };
      img.onload = tick;
      img.onerror = tick;
      img.src = u;
      return img;
    });
    // Sécurité : afficher après 15s même si certaines images traînent
    const timeout = window.setTimeout(() => !cancelled && setReady(true), 15000);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      imgs.forEach((i) => {
        i.onload = null;
        i.onerror = null;
      });
    };
  }, [urls.join("|")]);

  // Précharger le chapitre suivant en arrière-plan
  useEffect(() => {
    const next = chapters[idx + 1]?.urls ?? [];
    next.slice(0, 5).forEach((u) => {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      img.src = u;
    });
  }, [idx, chapters]);

  if (!manga) return <div className="p-8 text-muted-foreground">Chargement…</div>;

  const total = urls.length;
  const pct = total ? Math.round((loadedCount / total) * 100) : 0;

  return (
    <div className="min-h-screen bg-[oklch(0.08_0.02_280)]">
      <div className="sticky top-14 z-40 flex items-center gap-3 border-b border-mv-purple/15 bg-background/95 px-4 py-2 backdrop-blur">
        <Link to="/manga/$slug" params={{ slug }} className="text-xs text-muted-foreground hover:text-foreground">
          ← Retour
        </Link>
        <span className="text-sm font-bold">{manga.title}</span>
        <span className="ml-auto text-xs text-muted-foreground">
          Chapitre {idx + 1} / {chapters.length}
        </span>
      </div>

      {total > 0 && !ready && (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="text-sm font-bold text-foreground">
            Chargement du chapitre {idx + 1}…
          </div>
          <div className="text-xs text-muted-foreground">
            {loadedCount} / {total} pages ({pct}%)
          </div>
          <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-mv-purple/15">
            <div
              className="h-full bg-brand-gradient transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
          <button
            onClick={() => setReady(true)}
            className="mt-2 text-xs text-muted-foreground underline hover:text-foreground"
          >
            Afficher maintenant
          </button>
        </div>
      )}

      {total > 0 && ready && (
        <div className="flex flex-col items-center gap-0.5 py-4">
          {urls.map((u, i) => (
            <img
              key={i}
              src={u}
              alt={`page ${i + 1}`}
              className="w-full max-w-[800px]"
              referrerPolicy="no-referrer"
            />
          ))}
        </div>
      )}

      {total === 0 && (
        <div className="flex h-96 items-center justify-center px-8 text-center text-sm text-muted-foreground">
          Aucune page importée pour ce chapitre.
        </div>
      )}

      <div className="sticky bottom-0 flex items-center justify-center gap-3 border-t border-mv-purple/15 bg-background/95 px-4 py-3 backdrop-blur">
        {idx > 0 ? (
          <Link
            to="/manga/$slug/$chapter"
            params={{ slug, chapter: String(idx) }}
            className="rounded-lg border border-mv-purple/30 bg-mv-purple/10 px-4 py-2 text-xs font-bold hover:bg-mv-purple/20"
          >
            ← Précédent
          </Link>
        ) : (
          <span />
        )}
        {idx < chapters.length - 1 && (
          <Link
            to="/manga/$slug/$chapter"
            params={{ slug, chapter: String(idx + 2) }}
            className="rounded-lg bg-brand-gradient px-4 py-2 text-xs font-bold text-primary-foreground shadow-glow"
          >
            Suivant →
          </Link>
        )}
      </div>
    </div>
  );
}
