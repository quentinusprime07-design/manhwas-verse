import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { useEffect, useMemo, useRef, useState } from "react";
import { Settings, Maximize, Minimize, Sun, ArrowDown, ArrowRight, ChevronLeft, ChevronDown, X, Crown, Lock, MessageCircle, Flag, History, Heart } from "lucide-react";
import { useLibrary, useSaveProgress, useHistory, useMangaChapters, useIsPremium, useFavorites, useToggleFavorite } from "@/hooks/use-library";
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
  const { data: favorites } = useFavorites();
  const toggleFavorite = useToggleFavorite();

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
  const [hudVisible, setHudVisible] = useState(true);
  const [showChapterList, setShowChapterList] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLImageElement | null)[]>([]);
  const previousScrollRef = useRef(0);
  const accumulatedScrollRef = useRef(0);
  const userInteractedRef = useRef(false);

  // Marque-page sauvegardé pour ce chapitre
  const savedProgress = useMemo(() => {
    if (!manga) return null;
    const row = history.find((h) => h.manga_id === manga.id);
    if (row) return { chapterIndex: row.chapter_index, pageIndex: row.page_index ?? 0 };
    try {
      const raw = localStorage.getItem(`mv-reader-progress:${manga.id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { chapterIndex?: number; pageIndex?: number };
      if (typeof parsed.chapterIndex !== "number" || typeof parsed.pageIndex !== "number") return null;
      return { chapterIndex: parsed.chapterIndex, pageIndex: parsed.pageIndex };
    } catch { return null; }
  }, [history, manga]);
  const savedPage = savedProgress?.chapterIndex === idx ? savedProgress.pageIndex : 0;

  useEffect(() => {
    localStorage.setItem("mv-reader-brightness", String(brightness));
  }, [brightness]);
  useEffect(() => {
    localStorage.setItem("mv-reader-direction", direction);
  }, [direction]);

  useEffect(() => {
    userInteractedRef.current = false;
    window.scrollTo(0, 0);
    setLoadedCount(0);
    setReady(false);
    setCurrentPage(0);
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
    if (!ready || !manga || !userInteractedRef.current) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(`mv-reader-progress:${manga.id}`, JSON.stringify({ chapterIndex: idx, pageIndex: currentPage, updatedAt: new Date().toISOString() }));
      } catch { /* local storage may be unavailable */ }
      save.mutate({ mangaId: manga.id, chapterIndex: idx, pageIndex: currentPage });
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, ready, manga?.id, idx]);

  // Afficher le HUD à la remontée et le masquer à la descente.
  useEffect(() => {
    const target = fullscreen ? containerRef.current : window;
    if (!target) return;
    const markInteraction = () => { userInteractedRef.current = true; };
    const onScroll = () => {
      const position = fullscreen && containerRef.current ? containerRef.current.scrollTop : window.scrollY;
      const max = fullscreen && containerRef.current
        ? containerRef.current.scrollHeight - containerRef.current.clientHeight
        : document.documentElement.scrollHeight - window.innerHeight;
      const delta = position - previousScrollRef.current;
      previousScrollRef.current = position;
      if (position <= 2 || max - position <= 2) { setHudVisible(true); accumulatedScrollRef.current = 0; return; }
      if (Math.abs(delta) < 1) return;
      accumulatedScrollRef.current += delta;
      if (accumulatedScrollRef.current >= 20) { setHudVisible(false); accumulatedScrollRef.current = 0; }
      if (accumulatedScrollRef.current <= -20) { setHudVisible(true); accumulatedScrollRef.current = 0; }
    };
    previousScrollRef.current = fullscreen && containerRef.current ? containerRef.current.scrollTop : window.scrollY;
    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", markInteraction, { passive: true });
    window.addEventListener("touchstart", markInteraction, { passive: true });
    window.addEventListener("keydown", markInteraction);
    return () => {
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", markInteraction);
      window.removeEventListener("touchstart", markInteraction);
      window.removeEventListener("keydown", markInteraction);
    };
  }, [fullscreen]);

  const resumeSavedPage = () => {
    const el = pageRefs.current[savedPage];
    if (el) {
      userInteractedRef.current = true;
      setHudVisible(true);
      el.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
    }
  };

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
          ? "h-screen overflow-y-auto bg-[oklch(0.08_0.02_280)] pb-36"
          : "min-h-screen bg-[oklch(0.08_0.02_280)] pb-36"
      }
    >
      {/* Header flottant du lecteur */}
      <div className={cn(
        "sticky top-14 z-40 mx-auto flex max-w-5xl items-center gap-2 rounded-full border border-white/10 bg-[#18181b]/95 px-3 py-2 shadow-lg backdrop-blur transition-all duration-300 sm:gap-3 sm:px-4",
        hudVisible && (!fullscreen || fsControls) ? "translate-y-0 opacity-100" : "-translate-y-3 pointer-events-none opacity-0",
        fullscreen && "fixed left-2 right-2 top-3"
      )}>
        <Link to="/manga/$slug" params={{ slug }} aria-label="Retour au manhwa" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-zinc-200 hover:bg-white/10"><ChevronLeft className="h-5 w-5" /></Link>
        {manga.cover && <img src={manga.cover} alt="" className="h-8 w-8 shrink-0 rounded-md object-cover" referrerPolicy="no-referrer" /> }
        <div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold text-zinc-100 sm:text-sm">{manga.title}</div><div className="text-[10px] text-zinc-400">Chapitre {idx + 1}</div></div>
        <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-zinc-200 sm:text-xs">{ready && total > 0 ? `${currentPage + 1} / ${total}` : `Ch. ${idx + 1}`}</span>
        <button onClick={() => toggleFavorite.mutate({ mangaId: manga.id, on: !favorites?.has(manga.id) })} aria-label="Ajouter ou retirer des favoris" className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-white/10", favorites?.has(manga.id) ? "text-rose-400" : "text-zinc-300")}><Heart className={cn("h-[18px] w-[18px]", favorites?.has(manga.id) && "fill-current")} /></button>
        <Link to="/manga/$slug" params={{ slug }} aria-label="Voir les commentaires et avis" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-zinc-300 hover:bg-white/10"><MessageCircle className="h-[18px] w-[18px]" /></Link>
        <button onClick={() => setShowSettings((v) => !v)} aria-label="Paramètres" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-zinc-300 hover:bg-white/10"><Settings className="h-4 w-4" /></button>
        <button onClick={toggleFullscreen} aria-label="Plein écran" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-zinc-300 hover:bg-white/10">{fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}</button>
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

      {/* HUD inférieur flottant */}
      <div className={cn("fixed bottom-3 left-1/2 z-50 flex w-[calc(100%-1rem)] max-w-3xl -translate-x-1/2 flex-col items-center gap-2.5 transition-all duration-300", hudVisible && (!fullscreen || fsControls) ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0")}>
        {savedProgress && (savedProgress.chapterIndex !== idx || Math.abs(savedPage - currentPage) > 1) && <button onClick={resumeSavedPage} className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-[#18181b] px-5 py-2.5 text-sm font-medium text-[#f4f4f5] shadow-lg transition hover:bg-zinc-700 active:scale-[0.98]"><History className="h-[18px] w-[18px]" />Reprendre où vous en étiez</button>}
        <div className="flex w-full items-center justify-center gap-2 rounded-full border border-white/10 bg-[#18181b]/95 p-1.5 shadow-xl backdrop-blur sm:gap-3 sm:p-2">
          <button onClick={() => { window.location.href = `mailto:?subject=Signalement%20du%20chapitre&body=${encodeURIComponent(window.location.href)}`; }} aria-label="Signaler un problème" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#18181b] text-zinc-300 hover:bg-zinc-700"><Flag className="h-4 w-4" /></button>
          {idx > 0 ? <Link to="/manga/$slug/$chapter" params={{ slug, chapter: String(idx) }} className="hidden rounded-full px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/10 sm:inline-flex">‹ Précédent</Link> : <span className="hidden w-20 sm:block" /> }
          <div className="relative min-w-0 flex-1 sm:flex-none">
            <button onClick={() => setShowChapterList((v) => !v)} className="flex w-full items-center justify-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-white/15 sm:min-w-36"><span className="truncate">Chapitre {idx + 1}</span><ChevronDown className="h-3.5 w-3.5" /></button>
            {showChapterList && <div className="absolute bottom-full left-1/2 mb-3 max-h-64 w-48 -translate-x-1/2 overflow-y-auto rounded-2xl border border-white/10 bg-[#18181b] p-2 shadow-2xl">{chapters.map((_, i) => <Link key={i} to="/manga/$slug/$chapter" params={{ slug, chapter: String(i + 1) }} onClick={() => setShowChapterList(false)} className={cn("block rounded-lg px-3 py-2 text-xs hover:bg-white/10", i === idx ? "bg-white/10 font-bold text-white" : "text-zinc-400")}>Chapitre {i + 1}</Link>)}</div>}
          </div>
          {idx < chapters.length - 1 ? <Link to="/manga/$slug/$chapter" params={{ slug, chapter: String(idx + 2) }} className="hidden rounded-full px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/10 sm:inline-flex">Suivant ›</Link> : <span className="hidden w-16 sm:block" /> }
          <button onClick={() => setShowSettings((v) => !v)} aria-label="Paramètres de lecture" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#18181b] text-zinc-300 hover:bg-zinc-700"><Settings className="h-4 w-4" /></button>
        </div>
        <div className="flex w-full justify-between px-3 sm:hidden">{idx > 0 ? <Link to="/manga/$slug/$chapter" params={{ slug, chapter: String(idx) }} className="rounded-full bg-[#18181b] px-3 py-1.5 text-[11px] font-semibold text-zinc-300">‹ Précédent</Link> : <span />}{idx < chapters.length - 1 ? <Link to="/manga/$slug/$chapter" params={{ slug, chapter: String(idx + 2) }} className="rounded-full bg-[#18181b] px-3 py-1.5 text-[11px] font-semibold text-zinc-300">Suivant ›</Link> : <span />}</div>
      </div>
    </div>
  );
}
