import { createFileRoute, Link } from "@tanstack/react-router";
import { Crown, LockKeyhole } from "lucide-react";
import { MangaCard } from "@/components/MangaCard";
import { useAuth } from "@/hooks/use-auth";
import { useIsPremium, useLibrary } from "@/hooks/use-library";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/x-manhwa")({
  head: () => ({
    meta: [
      { title: "X-Manhwa — ManhwaVerse Premium" },
      { name: "description", content: "La sélection X-Manhwa réservée aux membres Premium de ManhwaVerse." },
      { property: "og:title", content: "X-Manhwa — ManhwaVerse Premium" },
      { property: "og:description", content: "La sélection X-Manhwa réservée aux membres Premium de ManhwaVerse." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: XManhwaPage,
});

function XManhwaPage() {
  const { user, loading, isAdmin } = useAuth();
  const isPremium = useIsPremium();
  const { data: library = [], isLoading } = useLibrary();

  if (loading || isLoading) {
    return <div className="p-8 text-center text-muted-foreground">Chargement…</div>;
  }

  if (!user) {
    return <AccessMessage title="Connecte-toi pour accéder à X-Manhwa" description="Cette sélection est réservée aux membres Premium." action="Connexion" to="/login" />;
  }

  if (!isPremium && !isAdmin) {
    return <AccessMessage title="Espace Premium" description="Ton compte doit être Premium pour accéder à la sélection X-Manhwa." action="Voir mon profil" to="/profil" />;
  }

  const items = library.filter((manga) => manga.is_x_manhwa);

  return (
    <main className="mx-auto min-h-[70vh] max-w-7xl px-5 py-8">
      <header className="mb-8 border-b border-border pb-6">
        <div className="mb-2 flex items-center gap-2 text-mv-gold">
          <Crown className="h-5 w-5" />
          <span className="text-xs font-black uppercase tracking-[2px]">Premium</span>
        </div>
        <h1 className="text-3xl font-black sm:text-4xl">X-Manhwa</h1>
        <p className="mt-2 text-sm text-muted-foreground">La sélection privée réservée aux membres Premium.</p>
      </header>

      {items.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-4 text-xl font-black">Recommandations X-Manhwa</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {[...items].sort((a, b) => b.stars - a.stars).slice(0, 10).map((manga) => (
              <div key={manga.id} className="flex-shrink-0"><MangaCard manga={manga} /></div>
            ))}
          </div>
        </section>
      )}

      {items.length > 0 && <h2 className="mb-4 text-xl font-black">Toute la sélection</h2>}
      {items.length ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((manga) => <MangaCard key={manga.id} manga={manga} />)}
        </div>
      ) : (
        <div className="border-y border-border py-16 text-center">
          <Crown className="mx-auto h-8 w-8 text-mv-gold" />
          <p className="mt-3 font-semibold">Aucun X-Manhwa pour le moment.</p>
          <p className="mt-1 text-sm text-muted-foreground">La sélection sera bientôt enrichie.</p>
        </div>
      )}
    </main>
  );
}

function AccessMessage({ title, description, action, to }: { title: string; description: string; action: string; to: "/login" | "/profil" }) {
  return (
    <main className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center px-5 text-center">
      <LockKeyhole className="h-10 w-10 text-mv-gold" />
      <h1 className="mt-4 text-2xl font-black">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      <Button asChild className="mt-6"><Link to={to}>{action}</Link></Button>
    </main>
  );
}