import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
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

  useEffect(() => {
    if (manga) save.mutate({ mangaId: manga.id, chapterIndex: idx });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manga?.id, idx]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [idx, slug]);

  if (!manga) return <div className="p-8 text-muted-foreground">Chargement…</div>;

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

      <div className="flex flex-col items-center gap-0.5 py-4">
        {ch?.urls?.length ? (
          ch.urls.map((u, i) => (
            <img
              key={i}
              src={u}
              alt={`page ${i + 1}`}
              className="w-full max-w-[800px]"
              loading="lazy"
              referrerPolicy="no-referrer"
              crossOrigin="anonymous"
            />
          ))
        ) : (
          <div className="flex h-96 max-w-[800px] items-center justify-center px-8 text-center text-sm text-muted-foreground">
            Aucune page importée pour ce chapitre.
          </div>
        )}
      </div>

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
