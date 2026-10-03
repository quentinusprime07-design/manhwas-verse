import { Link } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { memo, useState } from "react";
import { cardColors, slugify } from "@/lib/mv";
import { useAuth } from "@/hooks/use-auth";
import { useFavorites, useToggleFavorite, type Manga } from "@/hooks/use-library";
import { cn } from "@/lib/utils";
import { coverUrl } from "@/lib/cover";

function isValidCover(url: string | null): url is string {
  return !!url && /^(https?:|data:image\/|\/api\/public\/cover\/)/.test(url) && !url.includes("share.google");
}

const BOX: Record<"sm" | "md" | "lg", { w: number; h: number }> = {
  sm: { w: 120, h: 170 },
  md: { w: 140, h: 200 },
  lg: { w: 180, h: 260 },
};

function MangaCardBase({
  manga,
  size = "md",
  priority = false,
  noLink = false,
}: {
  manga: Manga;
  size?: "sm" | "md" | "lg";
  priority?: boolean;
  /** Désactive le lien interne quand la carte est déjà dans un lien parent. */
  noLink?: boolean;
}) {
  const { user } = useAuth();
  const { data: favs } = useFavorites();
  const toggle = useToggleFavorite();
  const isFav = favs?.has(manga.id) ?? false;
  const [broken, setBroken] = useState(false);
  const [direct, setDirect] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const dims = size === "lg" ? "w-[180px]" : size === "sm" ? "w-[120px]" : "w-[140px]";
  const imgH = size === "lg" ? "h-[260px]" : size === "sm" ? "h-[170px]" : "h-[200px]";
  const box = BOX[size];
  const showImg = isValidCover(manga.cover) && !broken;

  // Évite un lien imbriqué dans un lien (erreur d'hydratation)
  const inner = (
    <>
        <div className={cn("relative mb-2 w-full overflow-hidden rounded-lg shadow-card transition-transform group-hover:-translate-y-1", imgH)}>

          {showImg ? (
            <>
              {!loaded && (
                <div
                  className="absolute inset-0 animate-pulse"
                  style={{ background: cardColors[manga.col % cardColors.length], opacity: 0.35 }}
                />
              )}
              <img
                src={direct ? manga.cover! : coverUrl(manga.cover, box.w)!}
                alt={`Couverture de ${manga.title}`}
                loading={priority ? "eager" : "lazy"}
                fetchPriority={priority ? "high" : "auto"}
                decoding="async"
                referrerPolicy="no-referrer"
                sizes={`${box.w}px`}
                onLoad={() => setLoaded(true)}
                onError={() => (direct ? setBroken(true) : setDirect(true))}
                className={cn(
                  "h-full w-full object-cover transition-opacity duration-300",
                  loaded ? "opacity-100" : "opacity-0",
                )}
                width={box.w}
                height={box.h}
              />
            </>
          ) : (
            <div
              className="flex h-full w-full items-center justify-center p-2 text-center text-sm font-black"
              style={{ background: cardColors[manga.col % cardColors.length] }}
            >
              {manga.title}
            </div>
          )}
          {manga.is_new && (
            <span className="absolute left-2 top-2 rounded bg-mv-pink/90 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow">
              New
            </span>
          )}
          {user && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toggle.mutate({ mangaId: manga.id, on: !isFav });
              }}
              className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/60 backdrop-blur transition hover:bg-black/80"
              aria-label="Favori"
            >
              <Heart
                className={cn("h-3.5 w-3.5", isFav ? "fill-mv-pink text-mv-pink" : "text-white")}
              />
            </button>
          )}
        </div>
    </>
  );

  return (
    <div className={cn("group flex-shrink-0", dims)}>
      {noLink ? (
        <div className="relative block">{inner}</div>
      ) : (
        <Link to="/manga/$slug" params={{ slug: slugify(manga.title) }} className="relative block">
          {inner}
        </Link>
      )}
      <div className="truncate text-xs font-bold">{manga.title}</div>
      <div className="text-[10px] text-muted-foreground">
        {manga.genre} · ⭐ {manga.stars}
      </div>
    </div>
  );
}


export const MangaCard = memo(MangaCardBase);
