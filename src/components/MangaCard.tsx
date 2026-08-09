import { Link } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { memo, useState } from "react";
import { cardColors, slugify } from "@/lib/mv";
import { useAuth } from "@/hooks/use-auth";
import { useFavorites, useToggleFavorite, type Manga } from "@/hooks/use-library";
import { cn } from "@/lib/utils";

function isValidCover(url: string | null): url is string {
  return !!url && /^(https?:|data:image\/)/.test(url) && !url.includes("share.google");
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
}: {
  manga: Manga;
  size?: "sm" | "md" | "lg";
  priority?: boolean;
}) {
  const { user } = useAuth();
  const { data: favs } = useFavorites();
  const toggle = useToggleFavorite();
  const isFav = favs?.has(manga.id) ?? false;
  const [broken, setBroken] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const dims = size === "lg" ? "w-[180px]" : size === "sm" ? "w-[120px]" : "w-[140px]";
  const imgH = size === "lg" ? "h-[260px]" : size === "sm" ? "h-[170px]" : "h-[200px]";
  const box = BOX[size];
  const showImg = isValidCover(manga.cover) && !broken;

  return (
    <div className={cn("group flex-shrink-0", dims)}>
      <Link
        to="/manga/$slug"
        params={{ slug: slugify(manga.title) }}
        className="relative block"
      >
        <div className={cn("relative mb-2 w-full overflow-hidden rounded-lg shadow-card transition-transform group-hover:-translate-y-1", imgH)}>
          {showImg ? (
            <img
              src={manga.cover!}
              alt={manga.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setBroken(true)}
              className="h-full w-full object-cover"
              width={180}
              height={260}
            />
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
      </Link>
      <div className="truncate text-xs font-bold">{manga.title}</div>
      <div className="text-[10px] text-muted-foreground">
        {manga.genre} · ⭐ {manga.stars}
      </div>
    </div>
  );
}

export const MangaCard = memo(MangaCardBase);
