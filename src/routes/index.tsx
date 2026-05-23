import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cardColors, slugify } from "@/lib/mv";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  const { data: lib = [], isLoading } = useQuery({
    queryKey: ["library"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const news = lib.filter((m) => m.is_new).slice(0, 12);
  const hero = lib[0];

  return (
    <div>
      {hero && (
        <section className="relative flex h-80 items-center overflow-hidden bg-hero-gradient px-6">
          <div className="relative z-10 max-w-md">
            <span className="mb-3 inline-flex rounded-full border border-mv-pink/30 bg-mv-pink/15 px-2.5 py-1 text-[10px] uppercase tracking-[2px] text-mv-pink">
              Recommandé cette semaine
            </span>
            <h1 className="mb-2 text-5xl font-black leading-none">
              {hero.title.split(" ").slice(0, -1).join(" ")}{" "}
              <span className="text-mv-pink">{hero.title.split(" ").slice(-1)}</span>
            </h1>
            <p className="mb-4 text-sm text-muted-foreground">
              {hero.genre} · ⭐ {hero.stars}
            </p>
            <Link
              to="/manga/$slug"
              params={{ slug: slugify(hero.title) }}
              className="inline-flex rounded-lg bg-brand-gradient px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow"
            >
              ▶ Lire maintenant
            </Link>
          </div>
        </section>
      )}

      <section className="px-5 py-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-[2px]">
          <span className="h-4 w-1 rounded bg-mv-pink" /> Nouveautés
        </h2>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {news.map((m) => (
              <MangaCard key={m.id} manga={m} />
            ))}
          </div>
        )}
      </section>

      <section className="px-5 py-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-[2px]">
          <span className="h-4 w-1 rounded bg-mv-purple" /> Bibliothèque
          <span className="text-xs font-normal normal-case tracking-normal text-muted-foreground">
            ({lib.length})
          </span>
        </h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
          {lib.map((m) => (
            <MangaCard key={m.id} manga={m} />
          ))}
        </div>
      </section>
    </div>
  );
}

function MangaCard({ manga }: { manga: { id: string; title: string; genre: string; stars: number; col: number; cover: string | null } }) {
  return (
    <Link
      to="/manga/$slug"
      params={{ slug: slugify(manga.title) }}
      className="group w-[140px] flex-shrink-0"
    >
      <div className="relative mb-2 h-[200px] w-[140px] overflow-hidden rounded-lg shadow-card transition-transform group-hover:-translate-y-1">
        {manga.cover ? (
          <img
            src={manga.cover}
            alt={manga.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center p-2 text-center text-sm font-black"
            style={{ background: cardColors[manga.col % cardColors.length] }}
          >
            {manga.title}
          </div>
        )}
      </div>
      <div className="truncate text-xs font-bold">{manga.title}</div>
      <div className="text-[10px] text-muted-foreground">
        {manga.genre} · ⭐ {manga.stars}
      </div>
    </Link>
  );
}
