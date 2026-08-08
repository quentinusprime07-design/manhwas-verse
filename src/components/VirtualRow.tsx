import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

/**
 * Rangée horizontale virtualisée : seules les cartes visibles (+ un petit
 * overscan) sont montées dans le DOM, ce qui supprime le lag au scroll
 * quand une rangée contient des dizaines de manhwas.
 */
export function VirtualRow<T>({
  items,
  itemWidth,
  rowHeight,
  gap = 12,
  overscan = 4,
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

  const virtualizer = useVirtualizer({
    horizontal: true,
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => stride,
    overscan,
  });

  return (
    <div ref={parentRef} className="hscroll pb-2" style={{ height: rowHeight }}>
      <div
        className="relative"
        style={{ width: virtualizer.getTotalSize(), height: "100%" }}
      >
        {virtualizer.getVirtualItems().map((v) => (
          <div
            key={getKey(items[v.index], v.index)}
            className="absolute left-0 top-0 h-full"
            style={{ width: itemWidth, transform: `translateX(${v.start}px)` }}
          >
            {renderItem(items[v.index], v.index)}
          </div>
        ))}
      </div>
    </div>
  );
}
