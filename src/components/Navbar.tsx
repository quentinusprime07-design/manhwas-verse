import { Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { Search, Heart, BookOpen, User as UserIcon, LogOut, Shield } from "lucide-react";
import { useState } from "react";

export function Navbar() {
  const { user, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  return (
    <nav className="sticky top-0 z-50 flex h-14 items-center gap-3 border-b border-accent/20 bg-[oklch(0.15_0.025_280)] px-5">
      <Link to="/" className="text-xl font-black tracking-[3px] text-brand-gradient">
        MANHWAVERSE
      </Link>

      <ul className="ml-3 flex flex-1 list-none gap-4">
        <li>
          <Link
            to="/"
            className="text-[11px] uppercase tracking-[1px] text-muted-foreground transition-colors hover:text-foreground"
          >
            Accueil
          </Link>
        </li>
        {user && (
          <>
            <li>
              <Link
                to="/favoris"
                className="flex items-center gap-1 text-[11px] uppercase tracking-[1px] text-muted-foreground transition-colors hover:text-foreground"
              >
                <Heart className="h-3 w-3" /> Favoris
              </Link>
            </li>
            <li>
              <Link
                to="/historique"
                className="flex items-center gap-1 text-[11px] uppercase tracking-[1px] text-muted-foreground transition-colors hover:text-foreground"
              >
                <BookOpen className="h-3 w-3" /> Historique
              </Link>
            </li>
            <li>
              <Link
                to="/profil"
                className="text-[11px] uppercase tracking-[1px] text-muted-foreground transition-colors hover:text-foreground"
              >
                Profil
              </Link>
            </li>
            {isAdmin && (
              <li>
                <Link
                  to="/admin"
                  className="flex items-center gap-1 text-[11px] uppercase tracking-[1px] text-mv-pink hover:opacity-80"
                >
                  <Shield className="h-3 w-3" /> Admin
                </Link>
              </li>
            )}
          </>
        )}
      </ul>

      <form
        className="flex w-44 items-center gap-2 rounded-md border border-accent/20 bg-surface-2 px-2.5 py-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) navigate({ to: "/", search: { q: q.trim() } as never });
        }}
      >
        <Search className="h-3 w-3 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Rechercher…"
          className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
        />
      </form>

      {user ? (
        <button
          onClick={() => signOut()}
          className="flex items-center gap-1.5 rounded-md border border-accent/30 bg-surface-2 px-3 py-1.5 text-xs hover:border-accent"
        >
          <LogOut className="h-3 w-3" /> Déconnexion
        </button>
      ) : (
        <Link
          to="/login"
          className="flex items-center gap-1.5 rounded-md bg-brand-gradient px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-glow hover:opacity-90"
        >
          <UserIcon className="h-3 w-3" /> Connexion
        </Link>
      )}
    </nav>
  );
}
