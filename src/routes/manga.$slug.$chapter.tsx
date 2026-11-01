import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { useEffect, useMemo, useRef, useState } from "react";
import { Settings, Maximize, Minimize, Sun, ArrowDown, ArrowRight, ChevronLeft, X, Crown, Lock } from "lucide-react";
import { useLibrary, useSaveProgress, useHistory, useMangaChapters, useIsPremium } from "@/hooks/use-library";
import { slugify } from "@/lib/mv";
import { cn } from "@/lib/utils";
import { countdownLabel, freeAt, isChapterLocked } from "@/lib/premium";

export const Route = createFileRoute("/manga/$slug/$chapter")({
  head: ({ params }) => pageHead(`${params.slug.replace(/-/g, " ")} · Chapitre ${params.chapter}`, "Lis ce chapitre dans le lecteur ManhwaVerse."),
  component: Reader,
});

type Direction = "vertical" | "horizontal";

function loadSettings(): { brightness: number; direction: Direction } {
  if (typeof localStorage === "undefined") return { brightness: 100, direction: "vertical" };
  const b = parseInt(localStorage.getItem("mv-reader-brightness") || "100");
  const d = (localStorage.getItem("mv-reader-direction") as Direction) || "vertical";
  return { brightness: isNaN(b) ? 100 : b, direction: d === "horizontal" ? "horizontal" : "vertical" };
}

function Reader() {
  const { slug, chapter } = Route.useParams();
  const idx = Math.max(0, parseInt(chapter) - 1);
  const { data: lib = [] } = useLibrary();
  const { data: history = [] } = useHistory();
  const manga = lib.find((m) => slugify(m.title) === slug) ?? null;
  const save = useSaveProgress();

  const { data: chapters = [] } = useMangaChapters(manga?.id);
  const ch = chapters[idx];

  // Premium : le dernier chapitre est réservé 2 jours aux membres premium
  const isPremium = useIsPremium();
  const locked = isChapterLocked(manga, idx, isPremium);
  const unlockAt = freeAt(manga);
  const [, forceTick] = useState(0);
  useEffect(() => {
    if (!locked) return;
    const t = window.setInterval(() => forceTick((v) => v + 1), 1000);
    return () => window.clearInterval(t);
  }, [locked]);

  const urls = locked ? [] : (ch?.urls ?? []);

  const [loadedCount, setLoadedCount] = useState(0);
  const [ready, setReady] = useState(false);

  // Paramètres de lecture
  const initial = useMemo(loadSettings, []);
  const [brightness, setBrightness] = useState(initial.brightness);
  const [direction, setDirection] = useState<Direction>(initial.direction);
  const [showSettings, setShowSettings] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fsControls, setFsControls] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLImageElement | null)[]>([]);
  const resumedRef = useRef(false);

  // Marque-page sauvegardé pour ce chapitre
  const savedPage = useMemo(() => {
    if (!manga) return 0;
    const row = history.find((h) => h.manga_id === manga.id);
    if (row && row.chapter_index === idx) return row.page_index ?? 0;
    return 0;
  }, [history, manga, idx]);

  useEffect(() => {
    localStorage.setItem("mv-reader-brightness", String(brightness));
  }, [brightness]);
  useEffect(() => {
    localStorage.setItem("mv-reader-direction", direction);
  }, [direction]);

  // Enregistrer chapitre dès l'ouverture
  useEffect(() => {
    if (manga && !locked) save.mutate({ mangaId: manga.id, chapterIndex: idx, pageIndex: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manga?.id, idx, locked]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setLoadedCount(0);
    setReady(false);
    resumedRef.current = false;
  }, [idx, slug]);

  // Plein écran natif
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // En plein écran : le bouton de sortie disparaît quand la souris ne bouge pas
  useEffect(() => {
    if (!fullscreen) return;
    setFsControls(true);
    let t = window.setTimeout(() => setFsControls(false), 2500);
    const wake = () => {
      setFsControls(true);
      window.clearTimeout(t);
      t = window.setTimeout(() => setFsControls(false), 2500);
    };
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
    };
  }, [fullscreen]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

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

  // Reprendre à la page sauvegardée
  useEffect(() => {
    if (!ready || resumedRef.current || savedPage <= 0) return;
    resumedRef.current = true;
    const el = pageRefs.current[savedPage];
    if (el) {
      requestAnimationFrame(() =>
        el.scrollIntoView({ behavior: "auto", block: "start", inline: "start" }),
      );
    }
  }, [ready, savedPage]);

  // Suivre la page courante et sauvegarder (marque-page)
  useEffect(() => {
    if (!ready || !urls.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .map((e) => Number((e.target as HTMLElement).dataset.page));
        if (visible.length) setCurrentPage(Math.min(...visible));
      },
      { threshold: 0.5 },
    );
    pageRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [ready, urls.length]);

  // Sauvegarde différée de la page
  useEffect(() => {
    if (!ready || !manga) return;
    const t = setTimeout(() => {
      save.mutate({ mangaId: manga.id, chapterIndex: idx, pageIndex: currentPage });
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, ready, manga?.id, idx]);

  // Précharger le chapitre suivant
  useEffect(() => {
    const next = chapters[idx + 1]?.urls ?? [];
    next.slice(0, 5).forEach((u) => {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      img.src = u;
    });
  }, [idx, chapters]);

  if (!manga) return <div className="p-8 text-muted-foreground">Chargement…</div>;

  if (locked) {
    return (
      <div className="flex min-h-[80vh] items-center justify-center px-5">
        <div className="w-full max-w-md rounded-2xl border border-mv-gold/30 bg-surface p-8 text-center shadow-glow">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-mv-gold/15 text-mv-gold">
            <Lock className="h-8 w-8" />
          </div>
          <h1 className="text-xl font-black">Chapitre {idx + 1} — Premium</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Ce nouveau chapitre de <b>{manga.title}</b> est réservé aux membres premium.
          </p>
          <div className="mt-5 rounded-xl border border-border bg-surface-2 p-4">
            <div className="text-[10px] uppercase tracking-[2px] text-muted-foreground">Gratuit dans</div>
            <div className="mt-1 text-2xl font-black text-mv-gold">{countdownLabel(unlockAt)}</div>
          </div>
          <Link to="/profil" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-gradient px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow">
            <Crown className="h-4 w-4" /> Devenir premium
          </Link>
          <div className="mt-4 flex justify-center gap-3 text-xs">
            {idx > 0 && (
              <Link to="/manga/$slug/$chapter" params={{ slug, chapter: String(idx) }} className="text-mv-pink hover:underline">← Chapitre {idx}</Link>
            )}
            <Link to="/manga/$slug" params={{ slug }} className="text-muted-foreground hover:underline">Retour au manhwa</Link>
          </div>
        </div>
      </div>
    );
  }

  const total = urls.length;
  const pct = total ? Math.round((loadedCount / total) * 100) : 0;

  return (
    <div
      ref={containerRef}
      className={
        fullscreen
          ? "h-screen overflow-y-auto bg-[oklch(0.08_0.02_280)]"
          : "min-h-screen bg-[oklch(0.08_0.02_280)]"
      }
    >
      {/* Ligne d'info en haut : disparaît au repos en plein écran */}
      <div
        className={cn(
          "flex items-center gap-3 border-b border-mv-purple/15 bg-background/95 px-3 py-2 backdrop-blur transition-transform duration-300 sm:px-4",
          fullscreen
            ? `fixed left-0 right-0 top-0 z-50 ${fsControls ? "translate-y-0" : "-translate-y-full pointer-events-none"}`
            : "sticky top-14 z-40"
        )}
      >
        <Link
          to="/manga/$slug"
          params={{ slug }}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-accent/30 bg-surface-2 px-2.5 py-1.5 text-[11px] font-semibold text-foreground transition hover:border-mv-pink hover:text-mv-pink sm:px-3"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Retour
        </Link>
        <span className="flex-1 truncate px-1 text-sm font-bold">{manga.title}</span>
        <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-brand-gradient px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-primary-foreground shadow-glow sm:inline-flex">
          Ch. {idx + 1}/{chapters.length}
          {ready && total > 0 && (
            <>
              <span className="h-3 w-px bg-white/40" />
              p.{currentPage + 1}/{total}
            </>
          )}
        </span>
        <button
          onClick={() => setShowSettings((s) => !s)}
          aria-label="Paramètres de lecture"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-mv-purple/30 bg-mv-purple/10 hover:bg-mv-purple/20"
        >
          <Settings className="h-4 w-4" />
        </button>
        <button
          onClick={toggleFullscreen}
          aria-label="Plein écran"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-mv-purple/30 bg-mv-purple/10 hover:bg-mv-purple/20"
        >
          {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </button>
      </div>

      {/* Panneau de paramètres */}
      {showSettings && (
        <div className="sticky top-[6.25rem] z-30 mx-auto max-w-md rounded-b-xl border border-mv-purple/20 bg-surface/95 p-4 shadow-card backdrop-blur">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-bold">Paramètres de lecture</span>
            <button onClick={() => setShowSettings(false)} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-4">
            <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <Sun className="h-3.5 w-3.5" /> Luminosité — {brightness}%
            </label>
            <input
              type="range"
              min={30}
              max={130}
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
              className="w-full accent-mv-pink"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">Sens de lecture</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setDirection("vertical")}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${direction === "vertical" ? "border-mv-pink bg-mv-pink/15 text-mv-pink" : "border-border bg-surface-2 text-muted-foreground"}`}
              >
                <ArrowDown className="h-3.5 w-3.5" /> Vertical
              </button>
              <button
                onClick={() => setDirection("horizontal")}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${direction === "horizontal" ? "border-mv-pink bg-mv-pink/15 text-mv-pink" : "border-border bg-surface-2 text-muted-foreground"}`}
              >
                <ArrowRight className="h-3.5 w-3.5" /> Horizontal
              </button>
            </div>
          </div>
        </div>
      )}

      {total > 0 && !ready && (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="text-sm font-bold text-foreground">Chargement du chapitre {idx + 1}…</div>
          <div className="text-xs text-muted-foreground">
            {loadedCount} / {total} pages ({pct}%)
          </div>
          <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-mv-purple/15">
            <div className="h-full bg-brand-gradient transition-all duration-200" style={{ width: `${pct}%` }} />
          </div>
          <button onClick={() => setReady(true)} className="mt-2 text-xs text-muted-foreground underline hover:text-foreground">
            Afficher maintenant
          </button>
        </div>
      )}

      {total > 0 && ready && (
        <div
          style={{ filter: `brightness(${brightness}%)` }}
          className={
            direction === "horizontal"
              ? "flex snap-x snap-mandatory overflow-x-auto py-4"
              : "flex flex-col items-center gap-0.5 py-4"
          }
        >
          {urls.map((u, i) => (
            <img
              key={i}
              ref={(el) => {
                pageRefs.current[i] = el;
              }}
              data-page={i}
              src={u}
              alt={`page ${i + 1}`}
              className={
                direction === "horizontal"
                  ? "h-[calc(100vh-8rem)] w-auto max-w-none flex-shrink-0 snap-center object-contain"
                  : "w-full max-w-[800px]"
              }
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
