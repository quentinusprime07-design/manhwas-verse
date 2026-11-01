import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { MangaCard } from "@/components/MangaCard";
import { useAuth } from "@/hooks/use-auth";
import { useFavorites, useLibrary } from "@/hooks/use-library";

export const Route = createFileRoute("/favoris")({
  head: () => pageHead("Mes favoris", "Retrouve tes manhwas favoris sur ManhwaVerse."),
  component: Favoris,
});

function Favoris() {
  const { user, loading } = useAuth();
  const { data: lib = [] } = useLibrary();
  const { data: favs } = useFavorites();

  if (loading) return <div className="p-8 text-center text-muted-foreground">Chargement…</div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="mb-3 text-2xl font-black">❤️ Favoris</h1>
        <p className="mb-4 text-sm text-muted-foreground">Connecte-toi pour voir tes favoris.</p>
        <Link to="/login" className="inline-flex rounded-lg bg-brand-gradient px-5 py-2 text-sm font-semibold text-primary-foreground">
          Se connecter
        </Link>
      </div>
    );
  }

  const items = lib.filter((m) => favs?.has(m.id));

  return (
    <div className="px-5 py-6">
      <h1 className="mb-4 text-2xl font-black">❤️ Favoris</h1>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun favori pour le moment. Clique sur le ♥ d'un manhwa pour l'ajouter.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-4">
          {items.map((m) => (
            <MangaCard key={m.id} manga={m} />
          ))}
        </div>
      )}
    </div>
  );
}
