import { useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function StarRating({
  value,
  onChange,
  size = 18,
  readOnly = false,
}: {
  value: number;
  onChange?: (v: number) => void;
  size?: number;
  readOnly?: boolean;
}) {
  const [hover, setHover] = useState(0);
  const display = hover || value;

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => {
        const active = n <= display;
        const Wrapper = readOnly ? "span" : "button";
        return (
          <Wrapper
            key={n}
            type="button"
            {...(readOnly
              ? {}
              : {
                  onClick: () => onChange?.(n),
                  onMouseEnter: () => setHover(n),
                  onMouseLeave: () => setHover(0),
                  "aria-label": `${n} étoile${n > 1 ? "s" : ""}`,
                })}
            className={cn(
              "leading-none",
              !readOnly && "cursor-pointer transition-transform hover:scale-110",
            )}
          >
            <Star
              style={{ width: size, height: size }}
              className={cn(
                active ? "fill-mv-gold text-mv-gold" : "text-muted-foreground/40",
              )}
            />
          </Wrapper>
        );
      })}
    </div>
  );
}
