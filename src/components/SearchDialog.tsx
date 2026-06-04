"use client";

import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useLibrary } from "@/hooks/use-library";
import { slugify } from "@/lib/mv";
import { Search, Star, BookOpen, ArrowRight } from "lucide-react";

interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SearchDialog({ open, onOpenChange }: SearchDialogProps) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { data: lib = [] } = useLibrary();

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const handleSelect = useCallback(
    (title: string) => {
      onOpenChange(false);
      navigate({ to: "/manga/$slug", params: { slug: slugify(title) } });
    },
    [navigate, onOpenChange],
  );

  const normalize = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  const filtered = query.trim()
    ? lib.filter((m) => {
        const nq = normalize(query);
        return normalize(m.title).includes(nq) || normalize(m.genre).includes(nq);
      })
    : lib.slice(0, 10);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden border-accent/30 p-0 sm:max-w-lg">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Rechercher un manhwa, un genre…"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
              <Search className="h-8 w-8 opacity-30" />
              Aucun résultat trouvé.
            </CommandEmpty>
            <CommandGroup
              heading={
                query.trim()
                  ? `${filtered.length} résultat${filtered.length > 1 ? "s" : ""}`
                  : "Suggestions"
              }
            >
              {filtered.slice(0, 10).map((m) => (
                <CommandItem
                  key={m.id}
                  value={m.title}
                  onSelect={() => handleSelect(m.title)}
                  className="flex cursor-pointer items-center gap-3 px-2 py-2"
                >
                  {m.cover ? (
                    <img
                      src={m.cover}
                      alt=""
                      className="h-14 w-10 rounded object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="grid h-14 w-10 place-items-center rounded bg-surface text-muted-foreground">
                      <BookOpen className="h-4 w-4" />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col overflow-hidden">
                    <span className="truncate text-sm font-medium">
                      {m.title}
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{m.genre}</span>
                      <span>·</span>
                      <Star className="h-2.5 w-2.5 fill-mv-gold text-mv-gold" />
                      <span>{m.stars}</span>
                    </span>
                  </div>
                </CommandItem>
              ))}
              {query.trim() && filtered.length > 0 && (
                <CommandItem
                  value={`__all__${query}`}
                  onSelect={() => {
                    onOpenChange(false);
                    navigate({ to: "/", search: { q: query } });
                  }}
                  className="flex cursor-pointer items-center gap-2 px-2 py-2 text-mv-pink"
                >
                  <ArrowRight className="h-4 w-4" />
                  <span className="text-sm">
                    Voir tous les résultats pour « {query} »
                  </span>
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
