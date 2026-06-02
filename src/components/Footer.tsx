import { Link } from "@tanstack/react-router";
import { Heart, BookOpen } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-8 border-t border-accent/20 bg-[oklch(0.15_0.025_280)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-10 sm:flex-row sm:justify-between">
        <div className="max-w-xs">
          <div className="text-lg font-black tracking-[2px] text-brand-gradient">
            MANHWAVERSE
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Ta plateforme de lecture de manhwas. Découvre, suis et lis tes
            séries préférées, sur PC comme sur mobile.
          </p>
        </div>

        <div className="flex gap-12">
          <nav className="flex flex-col gap-2">
            <span className="mb-1 text-[11px] uppercase tracking-[1px] text-foreground">
              Navigation
            </span>
            <Link
              to="/"
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              Accueil
            </Link>
            <Link
              to="/favoris"
              className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <Heart className="h-3 w-3" /> Favoris
            </Link>
            <Link
              to="/historique"
              className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <BookOpen className="h-3 w-3" /> Historique
            </Link>
          </nav>

          <nav className="flex flex-col gap-2">
            <span className="mb-1 text-[11px] uppercase tracking-[1px] text-foreground">
              Compte
            </span>
            <Link
              to="/profil"
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              Profil
            </Link>
            <Link
              to="/login"
              className="text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              Connexion
            </Link>
          </nav>
        </div>
      </div>

      <div className="border-t border-accent/10 px-5 py-4 text-center text-[11px] text-muted-foreground">
        © {new Date().getFullYear()} ManhwaVerse. Tous droits réservés.
      </div>
    </footer>
  );
}
