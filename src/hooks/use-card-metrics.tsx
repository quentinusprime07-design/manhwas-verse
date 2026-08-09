import { useEffect, useState } from "react";

export type CardSize = "sm" | "md" | "lg";

export type CardMetrics = {
  size: CardSize;
  itemWidth: number;
  rowHeight: number;
  gap: number;
  overscan: number;
};

const METRICS: Record<CardSize, Omit<CardMetrics, "size">> = {
  // largeur de carte + hauteur image + bloc texte (~46px)
  sm: { itemWidth: 120, rowHeight: 218, gap: 10, overscan: 2 },
  md: { itemWidth: 140, rowHeight: 248, gap: 12, overscan: 3 },
  lg: { itemWidth: 180, rowHeight: 310, gap: 14, overscan: 4 },
};

function pick(width: number): CardSize {
  if (width < 640) return "sm";
  if (width < 1280) return "md";
  return "lg";
}

/** Métriques de carte adaptées à la largeur d'écran (mobile = plus petit + overscan réduit). */
export function useCardMetrics(): CardMetrics {
  const [size, setSize] = useState<CardSize>(() =>
    typeof window === "undefined" ? "md" : pick(window.innerWidth),
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const apply = () => setSize((prev) => {
      const next = pick(window.innerWidth);
      return next === prev ? prev : next;
    });
    // Recalcul debounced : évite les recalculs en rafale (et les saccades) pendant le resize
    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(apply, 150);
    };
    apply();
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  return { size, ...METRICS[size] };
}
