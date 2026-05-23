import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/historique")({
  component: () => (
    <div className="p-8 text-center text-muted-foreground">
      <h1 className="mb-2 text-2xl font-black text-foreground">📖 Historique</h1>
      <p>Bientôt disponible — étape 3 du plan.</p>
    </div>
  ),
});
