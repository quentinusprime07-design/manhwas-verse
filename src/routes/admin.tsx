import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/admin")({
  component: Admin,
});

function Admin() {
  const { isAdmin, loading } = useAuth();
  if (loading) return <div className="p-8 text-center text-muted-foreground">Chargement…</div>;
  if (!isAdmin)
    return (
      <div className="p-8 text-center">
        <h1 className="text-xl font-black">Accès refusé</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Cette page est réservée aux administrateurs.
        </p>
      </div>
    );
  return (
    <div className="p-8 text-center text-muted-foreground">
      <h1 className="mb-2 text-2xl font-black text-foreground">🛠 Admin</h1>
      <p>Bientôt disponible — étape 4 du plan.</p>
    </div>
  );
}
