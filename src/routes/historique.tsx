import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { useAuth } from "@/hooks/use-auth";
import { useHistory, useLibrary } from "@/hooks/use-library";
import { cardColors, slugify } from "@/lib/mv";

export const Route = createFileRoute("/historique")({
  head: () => pageHead("Historique de lecture", "Reprends tes chapitres et retrouve ton historique ManhwaVerse."),
  component: Historique,
});

function Historique() {
  const { user, loading } = useAuth();
  const { data: lib = [] } = useLibrary();
  const { data: history = [] } = useHistory();

  if (loading) return <div className="p-8 text-center text-muted-foreground">Chargement…</div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="mb-3 text-2xl font-black">📖 Historique</h1>
        <p className="mb-4 text-sm text-muted-foreground">Connecte-toi pour voir ton historique de lecture.</p>
        <Link to="/login" className="inline-flex rounded-lg bg-brand-gradient px-5 py-2 text-sm font-semibold text-primary-foreground">
          Se connecter
        </Link>
      </div>
    );
  }

  const items = history
    .map((h) => {
      const m = lib.find((x) => x.id === h.manga_id);
      return m ? { m, h } : null;
    })
    .filter(Boolean) as { m: NonNullable<ReturnType<typeof lib.find>>; h: (typeof history)[number] }[];

  return (
    <div className="px-5 py-6">
      <h1 className="mb-4 text-2xl font-black">📖 Historique</h1>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune lecture pour le moment.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map(({ m, h }) => {
            const total = m.chapter_count ?? 0;
            const pct = total > 0 ? Math.min(100, Math.round(((h.chapter_index + 1) / total) * 100)) : 0;
            return (
              <Link
                key={m.id}
                to="/manga/$slug/$chapter"
                params={{ slug: slugify(m.title), chapter: String(h.chapter_index + 1) }}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 transition hover:border-mv-pink/50"
              >
                <div className="h-16 w-12 flex-shrink-0 overflow-hidden rounded">
                  {m.cover ? (
                    <img src={m.cover} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-[9px] font-black" style={{ background: cardColors[m.col % cardColors.length] }}>
                      {m.title.slice(0, 8)}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold">{m.title}</div>
                  <div className="text-xs text-muted-foreground">Chapitre {h.chapter_index + 1}{total ? ` / ${total}` : ""}</div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-border">
                    <div className="h-full bg-brand-gradient" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">{pct}%</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
