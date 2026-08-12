import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronLeft, ChevronRight } from "lucide-react";


/**
 * Rangée horizontale virtualisée : seules les cartes visibles (+ un petit
 * overscan) sont montées dans le DOM, ce qui supprime le lag au scroll
 * quand une rangée contient des dizaines de manhwas.
 *
 * Sur mobile la hauteur, la largeur des cartes et l'overscan sont réduits
 * (voir useCardMetrics) pour limiter le nombre d'images décodées.
 */
export function VirtualRow<T>({
  items,
  itemWidth,
  rowHeight,
  gap = 12,
  overscan = 3,
  getKey,
  renderItem,
}: {
  items: T[];
  itemWidth: number;
  rowHeight: number;
  gap?: number;
  overscan?: number;
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const stride = itemWidth + gap;
  const [viewport, setViewport] = useState(0);

  // Mesure la largeur réelle pour adapter l'overscan (petits écrans = moins de cartes)
  useEffect(() => {
    const el = parentRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setViewport(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visible = viewport > 0 ? Math.ceil(viewport / stride) : 3;
  const effectiveOverscan = Math.max(1, Math.min(overscan, visible <= 3 ? 2 : overscan));

  const virtualizer = useVirtualizer({
    horizontal: true,
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => stride,
    overscan: effectiveOverscan,
  });

  const scrollBy = (dir: 1 | -1) => {
    const el = parentRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(stride, viewport * 0.8), behavior: "smooth" });
  };

  return (
    <div className="group relative">
      <div
        ref={parentRef}
        className="hscroll pb-2"
        style={{ height: rowHeight, contain: "layout paint" }}
        onWheel={(e) => {
          // Molette verticale -> défilement horizontal de la rangée
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && parentRef.current) {
            parentRef.current.scrollLeft += e.deltaY;
          }
        }}
      >
        <div
          className="relative"
          style={{ width: virtualizer.getTotalSize(), height: "100%" }}
        >
          {virtualizer.getVirtualItems().map((v) => (
            <div
              key={getKey(items[v.index], v.index)}
              className="absolute left-0 top-0 h-full will-change-transform"
              style={{ width: itemWidth, transform: `translate3d(${v.start}px,0,0)` }}
            >
              {renderItem(items[v.index], v.index)}
            </div>
          ))}
        </div>
      </div>

      {virtualizer.getTotalSize() > viewport + 4 && (
        <>
          <button
            type="button"
            aria-label="Précédent"
            onClick={() => scrollBy(-1)}
            className="absolute left-0 top-1/2 z-20 hidden -translate-y-1/2 rounded-full border border-border bg-background/85 p-2 shadow-lg transition hover:bg-background sm:block"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Suivant"
            onClick={() => scrollBy(1)}
            className="absolute right-0 top-1/2 z-20 hidden -translate-y-1/2 rounded-full border border-border bg-background/85 p-2 shadow-lg transition hover:bg-background sm:block"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}
    </div>
  );
}

