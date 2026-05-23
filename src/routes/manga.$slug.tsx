import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { slugify, cardColors } from "@/lib/mv";

export const Route = createFileRoute("/manga/$slug")({
  component: MangaPage,
});

function MangaPage() {
  const { slug } = Route.useParams();
  const { data: manga, isLoading } = useQuery({
    queryKey: ["manga", slug],
    queryFn: async () => {
      const { data } = await supabase.from("library").select("*");
      return data?.find((m) => slugify(m.title) === slug) ?? null;
    },
  });

  if (isLoading) return <div className="p-8 text-muted-foreground">Chargement…</div>;
  if (!manga) return <div className="p-8">Introuvable.</div>;

  const chapters = (manga.chapters as Array<{ urls: string[] }>) ?? [];

  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="flex gap-6">
        <div className="h-[280px] w-[200px] flex-shrink-0 overflow-hidden rounded-xl shadow-card">
          {manga.cover ? (
            <img src={manga.cover} alt={manga.title} className="h-full w-full object-cover" />
          ) : (
            <div
              className="flex h-full w-full items-center justify-center p-4 text-center font-black"
              style={{ background: cardColors[manga.col % cardColors.length] }}
            >
              {manga.title}
            </div>
          )}
        </div>
        <div className="flex-1">
          <h1 className="text-3xl font-black">{manga.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {manga.genre} · ⭐ {manga.stars} · {chapters.length} chapitre(s)
          </p>
        </div>
      </div>

      <h2 className="mb-3 mt-8 text-sm font-black uppercase tracking-[2px]">Chapitres</h2>
      {chapters.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun chapitre disponible.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-2">
          {chapters.map((_, i) => (
            <Link
              key={i}
              to="/manga/$slug/$chapter"
              params={{ slug, chapter: String(i + 1) }}
              className="rounded-lg border border-border bg-surface-2 py-2 text-center text-xs font-bold hover:border-accent"
            >
              {i + 1}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
