import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/page-head";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Settings,
  Maximize,
  Minimize,
  Sun,
  ArrowDown,
  ArrowRight,
  ChevronLeft,
  ChevronDown,
  X,
  Crown,
  Lock,
  MessageCircle,
  Heart,
} from "lucide-react";
import {
  useLibrary,
  useSaveProgress,
  useHistory,
  useMangaChapters,
  useIsPremium,
  useFavorites,
  useToggleFavorite,
} from "@/hooks/use-library";
import { slugify } from "@/lib/mv";
import { cn } from "@/lib/utils";
import { countdownLabel, freeAt, isChapterLocked } from "@/lib/premium";

export const Route = createFileRoute("/manga/$slug/$chapter")({
  head: ({ params }) =>
    pageHead(
      `${params.slug.replace(/-/g, " ")} · Chapitre ${params.chapter}`,
      "Lis ce chapitre dans le lecteur ManhwaVerse.",
    ),
  component: Reader,
});

type Direction = "vertical" | "horizontal";

type SavedProgress = {
  chapterIndex: number;
  pageIndex: number;
};

function loadSettings(): { brightness: number; direction: Direction } {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return { brightness: 100, direction: "vertical" };
  }
  try {
    const brightnessValue = Number.parseInt(
      localStorage.getItem("mv-reader-brightness") || "100",
      10,
    );
    const directionValue = localStorage.getItem("mv-reader-direction");
    return {
      brightness: Number.isNaN(brightnessValue)
        ? 100
        : Math.min(130, Math.max(30, brightnessValue)),
      direction: directionValue === "horizontal" ? "horizontal" : "vertical",
    };
  } catch {
    return { brightness: 100, direction: "vertical" };
  }
}

function readLocalProgress(mangaId: string): SavedProgress | null {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(`mv-reader-progress:${mangaId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.chapterIndex !== "number" ||
      typeof parsed?.pageIndex !== "number" ||
      !Number.isFinite(parsed.chapterIndex) ||
      !Number.isFinite(parsed.pageIndex) ||
      parsed.chapterIndex < 0 ||
      parsed.pageIndex < 0
    ) {
      return null;
    }
    return {
      chapterIndex: Math.floor(parsed.chapterIndex),
      pageIndex: Math.floor(parsed.pageIndex),
    };
  } catch {
    return null;
  }
}

function Reader() {
  const { slug, chapter } = Route.useParams();
  const parsedChapter = Number.parseInt(chapter, 10);
  const idx = Math.max(0, Number.isNaN(parsedChapter) ? 0 : parsedChapter - 1);

  const { data: lib = [] } = useLibrary();
  const { data: history = [] } = useHistory();
  const manga = useMemo(() => lib.find((m) => slugify(m.title) === slug) ?? null, [lib, slug]);
  const mangaId = manga?.id;

  const save = useSaveProgress();
  const mutateProgress = save.mutate;

  const { data: favorites } = useFavorites();
  const toggleFavorite = useToggleFavorite();

  const { data: chapters = [] } = useMangaChapters(mangaId);
  const ch = chapters[idx];

  const isPremium = useIsPremium();
  const locked = isChapterLocked(manga, idx, isPremium);
  const unlockAt = freeAt(manga);

  const [, forceTick] = useState(0);
  useEffect(() => {
    if (!locked) return;
    const timer = window.setInterval(() => forceTick((v) => v + 1), 1000);
    return () => window.clearInterval(timer);
  }, [locked]);

  const rawUrls = ch?.urls;
  const urls = useMemo(() => (locked ? [] : (rawUrls ?? [])), [locked, rawUrls]);

  const [loadedCount, setLoadedCount] = useState(0);
  const [ready, setReady] = useState(false);

  const [brightness, setBrightness] = useState(100);
  const [direction, setDirection] = useState<Direction>("vertical");
  const [settingsHydrated, setSettingsHydrated] = useState(false);

  useEffect(() => {
    const saved = loadSettings();
    setBrightness(saved.brightness);
    setDirection(saved.direction);
    setSettingsHydrated(true);
  }, []);

  const [showSettings, setShowSettings] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fsControls, setFsControls] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [hudVisible, setHudVisible] = useState(true);
  const [showChapterList, setShowChapterList] = useState(false);
  const [interactionVersion, setInteractionVersion] = useState(0);
  const [localProgress, setLocalProgress] = useState<SavedProgress | null>(null);

  useEffect(() => {
    setLocalProgress(mangaId ? readLocalProgress(mangaId) : null);
  }, [mangaId]);

  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLImageElement | null)[]>([]);
  const previousScrollRef = useRef(0);
  const accumulatedScrollRef = useRef(0);
  const userInteractedRef = useRef(false);
  const isRestoringRef = useRef(false);
  const restoredRef = useRef(false);
  const currentPageRef = useRef(0);
  const readyRef = useRef(false);

  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);
  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  const savedProgress = useMemo<SavedProgress | null>(() => {
    if (!mangaId) return null;
    const row = history.find((item) => item.manga_id === mangaId);
    if (row) {
      return {
        chapterIndex: Math.max(0, row.chapter_index ?? 0),
        pageIndex: Math.max(0, row.page_index ?? 0),
      };
    }
    return localProgress;
  }, [history, mangaId, localProgress]);

  const savedPage = savedProgress?.chapterIndex === idx ? savedProgress.pageIndex : 0;

  useEffect(() => {
    if (!settingsHydrated) return;
    try {
      localStorage.setItem("mv-reader-brightness", String(brightness));
    } catch {
      // Stockage local indisponible.
    }
  }, [brightness, settingsHydrated]);

  useEffect(() => {
    if (!settingsHydrated) return;
    try {
      localStorage.setItem("mv-reader-direction", direction);
    } catch {
      // Stockage local indisponible.
    }
  }, [direction, settingsHydrated]);

  // Réinitialisation lors d'un changement de chapitre.
  useEffect(() => {
    userInteractedRef.current = false;
    isRestoringRef.current = false;
    restoredRef.current = false;
    accumulatedScrollRef.current = 0;
    pageRefs.current = [];
    setLoadedCount(0);
    setReady(false);
    setCurrentPage(0);
    setHudVisible(true);
    setShowChapterList(false);

    if (containerRef.current) containerRef.current.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [idx, slug]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (!fullscreen) {
      setFsControls(true);
      return;
    }
    setFsControls(true);
    let timer = window.setTimeout(() => setFsControls(false), 2500);
    const wake = () => {
      setFsControls(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setFsControls(false), 2500);
    };
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake, { passive: true });
    window.addEventListener("keydown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [fullscreen]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await containerRef.current?.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Plein écran refusé ou indisponible.
    }
  };

  // Préchargement des images du chapitre.
  useEffect(() => {
    if (!urls.length) {
      setLoadedCount(0);
      setReady(true);
      return;
    }
    let cancelled = false;
    let done = 0;
    setLoadedCount(0);
    setReady(false);
    const images = urls.map((url) => {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      const onComplete = () => {
        if (cancelled) return;
        done += 1;
        setLoadedCount(done);
        if (done >= urls.length) setReady(true);
      };
      img.onload = onComplete;
      img.onerror = onComplete;
      img.src = url;
      return img;
    });
    const timeout = window.setTimeout(() => {
      if (!cancelled) setReady(true);
    }, 15000);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      images.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
    };
  }, [urls, idx, slug]);

  // Suivi de la page visible.
  useEffect(() => {
    if (!ready || !urls.length) return;
    const rootEl = fullscreen && containerRef.current ? containerRef.current : null;
    const areas = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const pageNum = Number((entry.target as HTMLElement).dataset["page"]);
          if (Number.isNaN(pageNum)) return;
          if (entry.isIntersecting) {
            areas.set(pageNum, entry.intersectionRect.width * entry.intersectionRect.height);
          } else {
            areas.delete(pageNum);
          }
        });
        if (isRestoringRef.current || areas.size === 0) return;
        let best = -1;
        let bestArea = -1;
        areas.forEach((area, pageNum) => {
          if (area > bestArea || (area === bestArea && pageNum < best)) {
            best = pageNum;
            bestArea = area;
          }
        });
        if (best >= 0) setCurrentPage(best);
      },
      { root: rootEl, threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
    );
    pageRefs.current.slice(0, urls.length).forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ready, urls.length, direction, fullscreen]);

  // Restauration de la page sauvegardée.
  useEffect(() => {
    if (!ready || !urls.length || savedPage <= 0) return;
    if (restoredRef.current || userInteractedRef.current) return;
    const pageIndex = Math.min(savedPage, urls.length - 1);
    const element = pageRefs.current[pageIndex];
    if (!element) return;
    restoredRef.current = true;
    isRestoringRef.current = true;
    let releaseTimer: number | undefined;
    const frame = window.requestAnimationFrame(() => {
      element.scrollIntoView({ behavior: "auto", block: "start", inline: "start" });
      setCurrentPage(pageIndex);
      releaseTimer = window.setTimeout(() => {
        isRestoringRef.current = false;
      }, 300);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (releaseTimer !== undefined) window.clearTimeout(releaseTimer);
      isRestoringRef.current = false;
    };
  }, [ready, savedPage, urls.length, idx]);

  // Conserver la page courante lors d'un changement de sens de lecture.
  useEffect(() => {
    if (!readyRef.current) return;
    const element = pageRefs.current[currentPageRef.current];
    if (!element) return;
    isRestoringRef.current = true;
    const frame = window.requestAnimationFrame(() => {
      element.scrollIntoView({ behavior: "auto", block: "start", inline: "start" });
    });
    const timer = window.setTimeout(() => {
      isRestoringRef.current = false;
    }, 300);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      isRestoringRef.current = false;
    };
  }, [direction]);

  // Sauvegarde différée uniquement après une vraie interaction.
  useEffect(() => {
    if (!ready || !mangaId || !userInteractedRef.current) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          `mv-reader-progress:${mangaId}`,
          JSON.stringify({
            chapterIndex: idx,
            pageIndex: currentPage,
            updatedAt: new Date().toISOString(),
          }),
        );
      } catch {
        // Stockage local indisponible.
      }
      mutateProgress({ mangaId, chapterIndex: idx, pageIndex: currentPage });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [currentPage, ready, mangaId, idx, mutateProgress, interactionVersion]);

  // Défilement : HUD et détection des interactions.
  useEffect(() => {
    const container = containerRef.current;
    const useContainer = fullscreen && container !== null;
    const scrollTarget: Window | HTMLDivElement = useContainer ? container : window;
    const interactionTarget: EventTarget = useContainer ? container : window;

    const markInteraction = () => {
      if (!isRestoringRef.current && !userInteractedRef.current) {
        userInteractedRef.current = true;
        setInteractionVersion((value) => value + 1);
      }
    };
    const getScrollMetrics = () => {
      if (useContainer) {
        return {
          position: container.scrollTop,
          max: container.scrollHeight - container.clientHeight,
        };
      }
      return {
        position: window.scrollY,
        max: document.documentElement.scrollHeight - window.innerHeight,
      };
    };
    const onScroll = () => {
      if (isRestoringRef.current) return;
      const { position, max } = getScrollMetrics();
      const delta = position - previousScrollRef.current;
      previousScrollRef.current = position;
      if (Math.abs(delta) < 1) return;
      if (position <= 2 || max - position <= 2) {
        setHudVisible(true);
        accumulatedScrollRef.current = 0;
        return;
      }
      accumulatedScrollRef.current += delta;
      if (accumulatedScrollRef.current >= 20) {
        setHudVisible(false);
        accumulatedScrollRef.current = 0;
      } else if (accumulatedScrollRef.current <= -20) {
        setHudVisible(true);
        accumulatedScrollRef.current = 0;
      }
    };

    previousScrollRef.current = getScrollMetrics().position;
    scrollTarget.addEventListener("scroll", onScroll, { passive: true });
    interactionTarget.addEventListener("wheel", markInteraction, { passive: true });
    interactionTarget.addEventListener("touchstart", markInteraction, { passive: true });
    interactionTarget.addEventListener("touchmove", markInteraction, { passive: true });
    interactionTarget.addEventListener("pointerdown", markInteraction);
    window.addEventListener("keydown", markInteraction);
    return () => {
      scrollTarget.removeEventListener("scroll", onScroll);
      interactionTarget.removeEventListener("wheel", markInteraction);
      interactionTarget.removeEventListener("touchstart", markInteraction);
      interactionTarget.removeEventListener("touchmove", markInteraction);
      interactionTarget.removeEventListener("pointerdown", markInteraction);
      window.removeEventListener("keydown", markInteraction);
    };
  }, [fullscreen]);

  // Précharger quelques images du chapitre suivant.
  useEffect(() => {
    const next = chapters[idx + 1]?.urls ?? [];
    next.slice(0, 5).forEach((url) => {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      img.src = url;
    });
  }, [idx, chapters]);

  if (!manga) {
    return <div className="p-8 text-muted-foreground">Chargement…</div>;
  }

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
            <div className="text-[10px] uppercase tracking-[2px] text-muted-foreground">
              Gratuit dans
            </div>
            <div className="mt-1 text-2xl font-black text-mv-gold">{countdownLabel(unlockAt)}</div>
          </div>
          <Link
            to="/profil"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-gradient px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow"
          >
            <Crown className="h-4 w-4" />
            Devenir premium
          </Link>
          <div className="mt-4 flex justify-center gap-3 text-xs">
            {idx > 0 && (
              <Link
                to="/manga/$slug/$chapter"
                params={{ slug, chapter: String(idx) }}
                className="text-mv-pink hover:underline"
              >
                ← Chapitre {idx}
              </Link>
            )}
            <Link
              to="/manga/$slug"
              params={{ slug }}
              className="text-muted-foreground hover:underline"
            >
              Retour au manhwa
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const total = urls.length;
  const pct = total ? Math.round((loadedCount / total) * 100) : 0;
  const hudShown = fullscreen ? fsControls : hudVisible;
  const isFav = Boolean(favorites?.has(manga.id));

  return (
    <div
      ref={containerRef}
      className={
        fullscreen
          ? "h-screen overflow-y-auto bg-background pb-36"
          : "min-h-screen bg-background pb-36"
      }
    >
      {/* Header flottant */}
      <div
        className={cn(
          "z-40 mx-auto flex max-w-5xl items-center gap-2 rounded-full border border-border bg-surface/95 px-3 py-2 shadow-lg backdrop-blur transition-all duration-300 sm:gap-3 sm:px-4",
          fullscreen ? "fixed left-2 right-2 top-3" : "sticky top-16 mx-2 sm:mx-auto",
          hudShown ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-3 opacity-0",
        )}
      >
        <Link
          to="/manga/$slug"
          params={{ slug }}
          aria-label="Retour au manhwa"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-foreground hover:bg-accent/10"
        >
          <ChevronLeft className="h-5 w-5" />
        </Link>

        {manga.cover && (
          <img
            src={manga.cover}
            alt=""
            className="hidden h-8 w-8 shrink-0 rounded-md object-cover sm:block"
            referrerPolicy="no-referrer"
          />
        )}

        <Button
          variant="ghost"
          type="button"
          onClick={() => {
            setShowSettings(false);
            setShowChapterList((v) => !v);
          }}
          className="flex min-w-0 flex-1 items-center gap-1 text-left"
          aria-label="Choisir un chapitre"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-foreground sm:text-sm">
              {manga.title}
            </span>
            <span className="block text-[10px] text-muted-foreground">Chapitre {idx + 1}</span>
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
              showChapterList && "rotate-180",
            )}
          />
        </Button>

        <span className="shrink-0 rounded-full bg-accent/10 px-2.5 py-1 text-[10px] font-semibold text-foreground sm:text-xs">
          {ready && total > 0 ? `${currentPage + 1} / ${total}` : `Ch. ${idx + 1}`}
        </span>

        <Button
          variant="ghost"
          type="button"
          onClick={() => toggleFavorite.mutate({ mangaId: manga.id, on: !isFav })}
          aria-label="Ajouter ou retirer des favoris"
          aria-pressed={isFav}
          disabled={toggleFavorite.isPending}
          className={cn(
            "grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-accent/10",
            isFav ? "text-mv-pink" : "text-foreground",
          )}
        >
          <Heart className={cn("h-4 w-4", isFav && "fill-current")} />
        </Button>

        <Button
          variant="ghost"
          type="button"
          onClick={() => {
            setShowChapterList(false);
            setShowSettings((s) => !s);
          }}
          aria-label="Paramètres de lecture"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-foreground hover:bg-accent/10"
        >
          <Settings className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          type="button"
          onClick={toggleFullscreen}
          aria-label={fullscreen ? "Quitter le plein écran" : "Plein écran"}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-foreground hover:bg-accent/10"
        >
          {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </Button>
      </div>

      {/* Liste des chapitres */}
      {showChapterList && chapters.length > 0 && (
        <div
          className={cn(
            "z-40 mx-auto mt-2 max-h-80 max-w-md overflow-y-auto rounded-xl border border-border bg-surface/95 p-2 shadow-lg backdrop-blur",
            fullscreen ? "fixed left-2 right-2 top-20" : "sticky top-32 mx-2 sm:mx-auto",
          )}
        >
          {chapters.map((_, i) => (
            <Link
              key={i}
              to="/manga/$slug/$chapter"
              params={{ slug, chapter: String(i + 1) }}
              className={cn(
                "block rounded-lg px-3 py-2 text-xs font-semibold",
                i === idx
                  ? "bg-mv-pink/15 text-mv-pink"
                  : "text-muted-foreground hover:bg-accent/10",
              )}
            >
              Chapitre {i + 1}
            </Link>
          ))}
        </div>
      )}

      {/* Panneau de paramètres */}
      {showSettings && (
        <div
          className={cn(
            "z-40 mx-auto mt-2 max-w-md rounded-xl border border-mv-purple/20 bg-surface/95 p-4 shadow-card backdrop-blur",
            fullscreen ? "fixed left-2 right-2 top-20" : "sticky top-32 mx-2 sm:mx-auto",
          )}
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-bold">Paramètres de lecture</span>
            <Button
              variant="ghost"
              type="button"
              onClick={() => setShowSettings(false)}
              aria-label="Fermer"
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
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
            <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">
              Sens de lecture
            </span>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="ghost"
                type="button"
                onClick={() => setDirection("vertical")}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${direction === "vertical" ? "border-mv-pink bg-mv-pink/15 text-mv-pink" : "border-border bg-surface-2 text-muted-foreground"}`}
              >
                <ArrowDown className="h-3.5 w-3.5" /> Vertical
              </Button>
              <Button
                variant="ghost"
                type="button"
                onClick={() => setDirection("horizontal")}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${direction === "horizontal" ? "border-mv-pink bg-mv-pink/15 text-mv-pink" : "border-border bg-surface-2 text-muted-foreground"}`}
              >
                <ArrowRight className="h-3.5 w-3.5" /> Horizontal
              </Button>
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
            <div
              className="h-full bg-brand-gradient transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
          <Button
            variant="ghost"
            type="button"
            onClick={() => setReady(true)}
            className="mt-2 text-xs text-muted-foreground underline hover:text-foreground"
          >
            Afficher maintenant
          </Button>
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
                  ? "h-[calc(100vh-8rem)] w-auto max-w-none shrink-0 snap-center object-contain"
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

      {/* Fin de chapitre */}
      {ready && (
        <div className="mx-auto mt-4 flex max-w-md items-center justify-center gap-3 px-4 text-xs">
          <Link
            to="/manga/$slug"
            params={{ slug }}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-muted-foreground hover:bg-accent/10"
          >
            <MessageCircle className="h-3.5 w-3.5" /> Avis
          </Link>
        </div>
      )}

      <div
        className={cn(
          "sticky bottom-0 mt-4 flex items-center justify-center gap-3 border-t border-mv-purple/15 bg-background/95 px-4 py-3 backdrop-blur transition-opacity duration-300",
          fullscreen && !fsControls && "pointer-events-none opacity-0",
        )}
      >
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
