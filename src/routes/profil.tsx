import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/profil")({
  component: Profil,
});

function Profil() {
  const { user, isAdmin } = useAuth();
  return (
    <div className="mx-auto max-w-md p-8">
      <h1 className="mb-4 text-2xl font-black">👤 Profil</h1>
      <div className="rounded-xl border border-border bg-surface p-4 text-sm">
        <p className="mb-2"><span className="text-muted-foreground">Email :</span> {user?.email ?? "—"}</p>
        <p><span className="text-muted-foreground">Rôle :</span> {isAdmin ? "Admin" : "Utilisateur"}</p>
      </div>
    </div>
  );
}
