import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function MangaCardSkeleton({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const dims = size === "lg" ? "w-[180px]" : size === "sm" ? "w-[120px]" : "w-[140px]";
  const imgH = size === "lg" ? "h-[260px]" : size === "sm" ? "h-[170px]" : "h-[200px]";
  return (
    <div className={cn("flex-shrink-0", dims)}>
      <Skeleton className={cn("mb-2 w-full rounded-lg", imgH)} />
      <Skeleton className="mb-1.5 h-3 w-3/4" />
      <Skeleton className="h-2.5 w-1/2" />
    </div>
  );
}

export function RowSkeleton({ count = 6 }: { count?: number }) {
  return (
    <section className="px-5 py-4">
      <Skeleton className="mb-3 h-4 w-40" />
      <div className="flex gap-3 overflow-hidden pb-2">
        {Array.from({ length: count }).map((_, i) => (
          <MangaCardSkeleton key={i} />
        ))}
      </div>
    </section>
  );
}

export function HomeSkeleton() {
  return (
    <div className="pb-12">
      <Skeleton className="h-[300px] w-full rounded-none sm:h-[400px]" />
      <RowSkeleton />
      <RowSkeleton />
      <RowSkeleton />
    </div>
  );
}
