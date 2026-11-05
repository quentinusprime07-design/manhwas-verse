import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { useEffect, useMemo, useState } from "react";
import { Search, ArrowLeft } from "lucide-react";
import { MangaCard } from "@/components/MangaCard";
import { HomeSkeleton } from "@/components/MangaCardSkeleton";
import { Reveal } from "@/components/Reveal";
import { VirtualRow } from "@/components/VirtualRow";
import { useCardMetrics } from "@/hooks/use-card-metrics";
import { Footer } from "@/components/Footer";
import { useLibrary, useHistory, type Manga } from "@/hooks/use-library";
import { slugify } from "@/lib/mv";
import { coverUrl } from "@/lib/cover";

export const Route = createFileRoute("/")({
  head: () => pageHead("Accueil", "Découvre les manhwas et les derniers chapitres ajoutés à ManhwaVerse."),
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({
    q: typeof s.q === "string" && s.q.trim() ? s.q : undefined,
  }),
  component: Home,
});

const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function Home() {
  const { data: fullLib = [], isLoading } = useLibrary();
  // Les X-Manhwa ont leur propre espace : jamais sur l'accueil.
  const lib = useMemo(() => fullLib.filter((m) => !m.is_x_manhwa), [fullLib]);
  const cm = useCardMetrics();
  const { data: history = [] } = useHistory();
  const { q } = Route.useSearch();

  // Hero rotatif
  const heroes = useMemo(() => lib.slice(0, 5), [lib]);
  const [heroIdx, setHeroIdx] = useState(0);
  useEffect(() => {
    if (heroes.length < 2) return;
    const t = setInterval(() => setHeroIdx((i) => (i + 1) % heroes.length), 6000);
    return () => clearInterval(t);
  }, [heroes.length]);
  const hero = heroes[heroIdx];

  // Continue
  const histMangas = useMemo(
    () =>
      history
        .map((h) => {
          const m = lib.find((x) => x.id === h.manga_id);
          return m ? { manga: m, h } : null;
        })
        .filter(Boolean) as { manga: Manga; h: { chapter_index: number; manga_id: string } }[],
    [history, lib],
  );

  // News + Top 10 + derniers chapitres
  const news = useMemo(() => lib.filter((m) => m.is_new).slice(0, 12), [lib]);
  const top10 = useMemo(() => [...lib].sort((a, b) => b.stars - a.stars).slice(0, 10), [lib]);
  const latest = useMemo(
    () =>
      [...lib]
        .filter((m) => (m.chapter_count ?? 0) > 0)
        .sort((a, b) => new Date(b.last_chapter_at ?? b.updated_at).getTime() - new Date(a.last_chapter_at ?? a.updated_at).getTime())
        .slice(0, 24),
    [lib],
  );

  // Résultats de recherche
  const results = useMemo(() => {
    if (!q) return null;
    const nq = normalize(q);
    return lib.filter((m) => normalize(m.title).includes(nq) || normalize(m.genre).includes(nq));
  }, [q, lib]);


  if (isLoading) {
    return <HomeSkeleton />;
  }

  if (results) {
    return (
      <div className="min-h-screen pb-12">
        <section className="relative overflow-hidden border-b border-accent/20 bg-hero-gradient px-5 py-8">
          <div className="relative z-10 flex flex-col items-start gap-2">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Search className="h-4 w-4" />
              <span>Recherche</span>
            </div>
            <h1 className="text-2xl font-black sm:text-3xl">« {q} »</h1>
            <p className="text-sm text-muted-foreground">
              {results.length} résultat{results.length > 1 ? "s" : ""}
            </p>
          </div>
        </section>

        <section className="px-5 py-6">
          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-surface p-12 text-center">
              <Search className="h-10 w-10 text-muted-foreground/40" />
              <div>
                <p className="text-sm font-medium">Aucun manhwa trouvé</p>
                <p className="text-xs text-muted-foreground">Essaie un autre titre ou genre.</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {results.map((m) => (
                <div key={m.id} className="mx-auto">
                  <MangaCard manga={m} />
                </div>
              ))}
            </div>
          )}
          <Link
            to="/"
            search={{}}
            className="mt-6 inline-flex items-center gap-1 text-sm text-mv-pink hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Retour à l'accueil
          </Link>
        </section>
        <Footer />
      </div>
    );
  }

  return (
    <div className="pb-12">
      {hero && (
        <section className="relative flex h-[300px] items-center overflow-hidden bg-hero-gradient px-4 sm:h-[400px] sm:px-6">
          {hero.cover && (
            <img
              src={coverUrl(hero.cover, 640)!}
              alt=""
              aria-hidden
              decoding="async"
              referrerPolicy="no-referrer"
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover opacity-25"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/85 to-transparent" />
          <div className="relative z-10 flex w-full items-center gap-5 sm:gap-8">
            <Link
              to="/manga/$slug"
              params={{ slug: slugify(hero.title) }}
              className="hidden flex-shrink-0 overflow-hidden rounded-xl shadow-glow ring-1 ring-white/10 transition-transform hover:-translate-y-1 sm:block"
            >
              {hero.cover ? (
                <img
                  src={coverUrl(hero.cover, 210)!}
                  alt={hero.title}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  fetchPriority="high"
                  className="h-[300px] w-[210px] object-cover"
                />
              ) : (
                <div className="grid h-[300px] w-[210px] place-items-center bg-surface-2 p-3 text-center text-lg font-black">
                  {hero.title}
                </div>
              )}
            </Link>
            <div className="max-w-xl">
              <span className="mb-3 inline-flex rounded-full border border-mv-pink/30 bg-mv-pink/15 px-2.5 py-1 text-[10px] uppercase tracking-[2px] text-mv-pink">
                Recommandé cette semaine
              </span>
              <h1 className="mb-2 text-3xl font-black leading-none sm:text-5xl">
                {hero.title}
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
              {heroes.length > 1 && (
                <div className="mt-5 flex gap-1.5">
                  {heroes.map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setHeroIdx(i)}
                      className={`h-1.5 rounded-full transition-all ${i === heroIdx ? "w-6 bg-mv-pink" : "w-1.5 bg-white/30"}`}
                      aria-label={`Hero ${i + 1}`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {histMangas.length > 0 && (
        <Row title="Continuer la lecture" accent="mv-purple">
          <VirtualRow
            items={histMangas}
            itemWidth={cm.itemWidth}
            rowHeight={cm.rowHeight}
            gap={cm.gap}
            overscan={cm.overscan}
            getKey={({ manga }) => manga.id}
            renderItem={({ manga, h }) => (
              <Link
                to="/manga/$slug/$chapter"
                params={{ slug: slugify(manga.title), chapter: String(h.chapter_index + 1) }}
                className="block"
              >
                <div className="relative">
                  <MangaCard manga={manga} size={cm.size} noLink />
                  <span className="pointer-events-none absolute bottom-9 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                    Ch. {h.chapter_index + 1}
                  </span>
                </div>
              </Link>
            )}
          />
        </Row>
      )}

      {news.length > 0 && (
        <Row title="Nouveautés" accent="mv-pink">
          <VirtualRow
            items={news}
            itemWidth={cm.itemWidth}
            rowHeight={cm.rowHeight}
            gap={cm.gap}
            overscan={cm.overscan}
            getKey={(m) => m.id}
            renderItem={(m) => <MangaCard manga={m} size={cm.size} />}
          />
        </Row>
      )}

      {top10.length > 0 && (
        <Reveal>
          <section className="row-cv px-5 py-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-[2px]">
              <span className="h-4 w-1 rounded bg-mv-gold" /> Top 10
            </h2>
            <VirtualRow
              items={top10}
              itemWidth={cm.itemWidth + 24}
              rowHeight={cm.rowHeight}
              gap={cm.gap}
              overscan={cm.overscan}
              getKey={(m) => m.id}
              renderItem={(m, i) => (
                <div className="relative">
                  <span className="pointer-events-none absolute -left-1 -top-2 z-10 text-6xl font-black leading-none text-mv-gold/80 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
                    {i + 1}
                  </span>
                  <div className="pl-6">
                    <MangaCard manga={m} size={cm.size} />
                  </div>
                </div>
              )}
            />
          </section>
        </Reveal>
      )}

      {latest.length > 0 && (
        <Reveal>
          <section className="row-cv px-5 py-4">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-black uppercase tracking-[2px]">
              <span className="h-4 w-1 rounded bg-mv-purple" /> Derniers chapitres
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {latest.map((m) => {
                const n = m.chapter_count ?? 0;
                return (
                  <Link
                    key={m.id}
                    to="/manga/$slug/$chapter"
                    params={{ slug: slugify(m.title), chapter: String(Math.max(n, 1)) }}
                    className="block"
                  >
                    <div className="relative">
                      <MangaCard manga={m} size={cm.size} noLink />
                      {n > 0 && (
                        <span className="pointer-events-none absolute bottom-9 left-2 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          Ch. {n}
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </Reveal>
      )}

      <Footer />

    </div>
  );
}

function Row({
  title,
  accent,
  children,
}: {
  title: string;
  accent: "mv-pink" | "mv-purple" | "mv-gold";
  children: React.ReactNode;
}) {
  const bar = { "mv-pink": "bg-mv-pink", "mv-purple": "bg-mv-purple", "mv-gold": "bg-mv-gold" }[accent];
  return (
    <Reveal>
      <section className="row-cv px-5 py-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-[2px]">
          <span className={`h-4 w-1 rounded ${bar}`} /> {title}
        </h2>
        {children}
      </section>
    </Reveal>
  );
}
