import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import {
  Search,
  Heart,
  BookOpen,
  User as UserIcon,
  LogOut,
  Shield,
  Menu,
  X,
  Sun,
  Moon,
} from "lucide-react";
import { useState, useEffect } from "react";
import { SearchDialog } from "@/components/SearchDialog";

export function Navbar() {
  const { user, isAdmin, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const close = () => setOpen(false);

  const navLinks = (
    <>
      <Link
        to="/"
        onClick={close}
        className="text-[11px] uppercase tracking-[1px] text-muted-foreground transition-colors hover:text-foreground"
      >
        Accueil
      </Link>
      {user && (
        <>
          <Link
            to="/favoris"
            onClick={close}
            className="flex items-center gap-1 text-[11px] uppercase tracking-[1px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <Heart className="h-3 w-3" /> Favoris
          </Link>
          <Link
            to="/historique"
            onClick={close}
            className="flex items-center gap-1 text-[11px] uppercase tracking-[1px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <BookOpen className="h-3 w-3" /> Historique
          </Link>
          <Link
            to="/profil"
            onClick={close}
            className="text-[11px] uppercase tracking-[1px] text-muted-foreground transition-colors hover:text-foreground"
          >
            Profil
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              onClick={close}
              className="flex items-center gap-1 text-[11px] uppercase tracking-[1px] text-mv-pink hover:opacity-80"
            >
              <Shield className="h-3 w-3" /> Admin
            </Link>
          )}
        </>
      )}
    </>
  );

  const runSearch = (value: string) => {
    setQ(value);
    const trimmed = value.trim();
    navigate({
      to: "/",
      search: (trimmed ? { q: trimmed } : {}) as never,
      replace: true,
    });
  };

  const searchForm = (
    <form
      className="flex items-center gap-2 rounded-md border border-accent/20 bg-surface-2 px-2.5 py-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        runSearch(q);
        close();
      }}
    >
      <Search className="h-3 w-3 text-muted-foreground" />
      <input
        value={q}
        onChange={(e) => runSearch(e.target.value)}
        placeholder="Rechercher…"
        className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
      />
      {q && (
        <button
          type="button"
          onClick={() => runSearch("")}
          aria-label="Effacer"
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </form>
  );

  const themeButton = (
    <button
      onClick={toggle}
      aria-label="Changer de thème"
      className="flex h-9 w-9 items-center justify-center rounded-md border border-accent/30 bg-surface-2 transition hover:border-accent"
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );

  const authButton = user ? (
    <button
      onClick={() => {
        signOut();
        close();
      }}
      className="flex items-center justify-center gap-1.5 rounded-md border border-accent/30 bg-surface-2 px-3 py-1.5 text-xs hover:border-accent"
    >
      <LogOut className="h-3 w-3" /> Déconnexion
    </button>
  ) : (
    <Link
      to="/login"
      onClick={close}
      className="flex items-center justify-center gap-1.5 rounded-md bg-brand-gradient px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-glow hover:opacity-90"
    >
      <UserIcon className="h-3 w-3" /> Connexion
    </Link>
  );

  return (
    <nav className="sticky top-0 z-50 border-b border-accent/20 bg-[oklch(0.15_0.025_280)]">
      <div className="flex h-14 items-center gap-3 px-4 sm:px-5">
        <Link to="/" className="text-lg font-black tracking-[2px] text-brand-gradient sm:text-xl sm:tracking-[3px]">
          MANHWAVERSE
        </Link>

        {/* Desktop nav */}
        <ul className="ml-3 hidden flex-1 list-none items-center gap-4 md:flex">
          {navLinks}
        </ul>

        <div className="hidden w-44 md:block">{searchForm}</div>
        <div className="hidden md:block">{themeButton}</div>
        <div className="hidden md:block">{authButton}</div>

        {/* Mobile controls */}
        <div className="ml-auto flex items-center gap-2 md:hidden">
          {themeButton}
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label="Menu"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-accent/30 bg-surface-2"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>



      {/* Mobile menu */}
      {open && (
        <>
          <div
            className="fixed inset-0 top-14 z-40 bg-black/50 md:hidden"
            onClick={close}
          />
          <div className="animate-in slide-in-from-top-2 fade-in relative z-50 flex flex-col gap-4 border-t border-accent/20 bg-[oklch(0.15_0.025_280)] px-4 py-4 duration-200 md:hidden">
            <div className="flex flex-col gap-3">{navLinks}</div>
            {searchForm}
            {authButton}
          </div>
        </>
      )}
    </nav>
  );
}
