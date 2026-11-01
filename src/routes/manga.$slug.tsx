import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { Heart, Lock } from "lucide-react";
import { isChapterLocked } from "@/lib/premium";
import { useLibrary, useFavorites, useToggleFavorite, useMangaChapters, useIsPremium } from "@/hooks/use-library";
import { slugify, cardColors } from "@/lib/mv";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { MangaReviews } from "@/components/MangaReviews";

export const Route = createFileRoute("/manga/$slug")({
  head: ({ params }) => pageHead(params.slug.replace(/-/g, " "), "Retrouve les chapitres et les avis de ce manhwa sur ManhwaVerse."),
  component: MangaPage,
});

function MangaPage() {
  const { slug } = Route.useParams();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data: lib = [], isLoading } = useLibrary();
  const { user } = useAuth();
  const { data: favs } = useFavorites();
  const toggle = useToggleFavorite();
  const manga = lib.find((m) => slugify(m.title) === slug) ?? null;
  const { data: loadedChapters } = useMangaChapters(manga?.id);
  const isPremium = useIsPremium();

  if (pathname !== `/manga/${slug}`) return <Outlet />;

  if (isLoading) return <div className="p-8 text-muted-foreground">Chargement…</div>;
  if (!manga) return <div className="p-8">Introuvable.</div>;

  const chapters =
    loadedChapters ?? (Array.from({ length: manga.chapter_count ?? 0 }, () => ({})) as Array<{ urls?: string[] }>);
  const isFav = favs?.has(manga.id) ?? false;

  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="h-[280px] w-[200px] flex-shrink-0 overflow-hidden rounded-xl shadow-card">
          {manga.cover ? (
            <img src={manga.cover} alt={manga.title} decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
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
          <div className="mt-4 flex gap-2">
            {chapters.length > 0 && (
              <Link
                to="/manga/$slug/$chapter"
                params={{ slug, chapter: "1" }}
                className="rounded-lg bg-brand-gradient px-5 py-2 text-sm font-semibold text-primary-foreground shadow-glow"
              >
                ▶ Lire chapitre 1
              </Link>
            )}
            {user && (
              <button
                onClick={() => toggle.mutate({ mangaId: manga.id, on: !isFav })}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-semibold transition",
                  isFav
                    ? "border-mv-pink/50 bg-mv-pink/15 text-mv-pink"
                    : "border-border bg-surface-2 hover:border-mv-pink/40",
                )}
              >
                <Heart className={cn("h-4 w-4", isFav && "fill-mv-pink")} />
                {isFav ? "Favori" : "Ajouter"}
              </button>
            )}
          </div>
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
              className={cn(
                "inline-flex items-center justify-center gap-1 rounded-lg border py-2 text-center text-xs font-bold hover:border-mv-pink",
                isChapterLocked(manga, i, isPremium) ? "border-mv-gold/50 bg-mv-gold/10 text-mv-gold" : "border-border bg-surface-2",
              )}
            >
              {isChapterLocked(manga, i, isPremium) && <Lock className="h-3 w-3" />}
              {i + 1}
            </Link>
          ))}
        </div>
      )}

      <MangaReviews mangaId={manga.id} />
    </div>
  );
}
