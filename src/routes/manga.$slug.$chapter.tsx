import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { slugify } from "@/lib/mv";

export const Route = createFileRoute("/manga/$slug/$chapter")({
  component: Reader,
});

function Reader() {
  const { slug, chapter } = Route.useParams();
  const idx = Math.max(0, parseInt(chapter) - 1);

  const { data: manga } = useQuery({
    queryKey: ["manga", slug],
    queryFn: async () => {
      const { data } = await supabase.from("library").select("*");
      return data?.find((m) => slugify(m.title) === slug) ?? null;
    },
  });

  if (!manga) return <div className="p-8 text-muted-foreground">Chargement…</div>;

  const chapters = (manga.chapters as Array<{ urls: string[] }>) ?? [];
  const ch = chapters[idx];

  return (
    <div className="min-h-screen bg-[#050508]">
      <div className="sticky top-14 z-40 flex items-center gap-3 border-b border-accent/15 bg-[oklch(0.13_0.02_280)]/95 px-4 py-2 backdrop-blur">
        <Link to="/manga/$slug" params={{ slug }} className="text-xs text-muted-foreground hover:text-foreground">
          ← Retour
        </Link>
        <span className="text-sm font-bold">{manga.title}</span>
        <span className="ml-auto text-xs text-muted-foreground">Chapitre {idx + 1}</span>
      </div>

      <div className="flex flex-col items-center gap-0.5 py-4">
        {ch?.urls?.length ? (
          ch.urls.map((u, i) => (
            <img key={i} src={u} alt={`page ${i + 1}`} className="w-full max-w-[800px]" loading="lazy" />
          ))
        ) : (
          <div className="flex h-96 max-w-[800px] items-center justify-center px-8 text-center text-sm text-muted-foreground">
            Aucune page importée pour ce chapitre.
          </div>
        )}
      </div>

      <div className="sticky bottom-0 flex items-center justify-center gap-3 border-t border-accent/15 bg-[oklch(0.13_0.02_280)]/95 px-4 py-3 backdrop-blur">
        {idx > 0 && (
          <Link
            to="/manga/$slug/$chapter"
            params={{ slug, chapter: String(idx) }}
            className="rounded-lg border border-accent/30 bg-accent/10 px-4 py-2 text-xs font-bold"
          >
            ← Précédent
          </Link>
        )}
        {idx < chapters.length - 1 && (
          <Link
            to="/manga/$slug/$chapter"
            params={{ slug, chapter: String(idx + 2) }}
            className="rounded-lg border border-accent/30 bg-accent/10 px-4 py-2 text-xs font-bold"
          >
            Suivant →
          </Link>
        )}
      </div>
    </div>
  );
}
