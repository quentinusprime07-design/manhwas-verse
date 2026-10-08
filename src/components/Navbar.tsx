import { Link, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";
import {
  Search,
  Heart,
  Home,
  BookOpen,
  User as UserIcon,
  LogOut,
  Shield,
  Menu,
  X,
  Sun,
  Moon,
  Crown,
  type LucideIcon,
} from "lucide-react";
import { useState, useEffect } from "react";
import { SearchDialog } from "@/components/SearchDialog";
import { useProfile } from "@/hooks/use-library";

function NavLink({
  to,
  icon: Icon,
  children,
  exact = false,
  onClick,
  mobile = false,
  accent,
}: {
  to: string;
  icon?: LucideIcon;
  children: React.ReactNode;
  exact?: boolean;
  onClick?: () => void;
  mobile?: boolean;
  accent?: boolean;
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const active = exact ? pathname === to : pathname.startsWith(to);

  if (mobile) {
    return (
      <Link
        to={to}
        onClick={onClick}
        className={cn(
          "flex items-center gap-3 rounded-lg border-l-2 px-3 py-2.5 text-sm font-medium transition-all",
          active
            ? "border-mv-pink bg-surface-2 text-foreground"
            : "border-transparent text-muted-foreground hover:bg-surface-2/60 hover:text-foreground",
          accent && !active && "text-mv-pink hover:text-mv-pink"
        )}
      >
        {Icon && <Icon className={cn("h-4 w-4", active && "text-mv-pink")} />}
        <span>{children}</span>
      </Link>
    );
  }

  return (
    <Link
      to={to}
      onClick={onClick}
      className={cn(
        "hidden items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[1px] transition-all md:flex",
        active
          ? "bg-surface-2 text-foreground shadow-[inset_0_-2px_0_0_var(--mv-pink)]"
          : "text-muted-foreground hover:bg-surface-2/60 hover:text-foreground",
        accent && !active && "text-mv-pink hover:text-mv-pink"
      )}
    >
      {Icon && <Icon className="h-3.5 w-3.5" />}
      <span>{children}</span>
    </Link>
  );
}

export function Navbar() {
  const { user, isAdmin, signOut } = useAuth();
  const { data: profile } = useProfile();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const close = () => setOpen(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (
          tag === "input" ||
          tag === "textarea" ||
          tag === "select" ||
          (e.target as HTMLElement)?.isContentEditable
        )
          return;
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const items: { to: string; label: string; icon: LucideIcon; exact?: boolean; admin?: boolean }[] = [
    { to: "/", label: "Accueil", icon: Home, exact: true },
  ];
  if (user) {
    items.push(
      { to: "/favoris", label: "Favoris", icon: Heart },
      { to: "/historique", label: "Historique", icon: BookOpen },
      { to: "/profil", label: "Profil", icon: UserIcon }
    );
  }
  if (isAdmin || profile?.is_premium) {
    items.push({ to: "/x-manhwa", label: "X-Manhwa", icon: Crown });
  }
  if (isAdmin) {
    items.push({ to: "/admin", label: "Admin", icon: Shield, admin: true });
  }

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

  const desktopSearchTrigger = (
    <button
      onClick={() => setSearchOpen(true)}
      className="hidden w-44 items-center gap-2 rounded-md border border-accent/20 bg-surface-2 px-2.5 py-1.5 text-xs text-muted-foreground transition hover:border-accent/40 hover:text-foreground md:flex"
    >
      <Search className="h-3 w-3 shrink-0" />
      <span className="flex-1 text-left">Rechercher…</span>
      <kbd className="hidden rounded bg-accent/20 px-1 py-0.5 text-[10px] font-mono text-muted-foreground lg:inline">
        /
      </kbd>
    </button>
  );

  const mobileSearchTrigger = (
    <button
      onClick={() => setSearchOpen(true)}
      className="flex h-9 w-9 items-center justify-center rounded-md border border-accent/30 bg-surface-2 md:hidden"
      aria-label="Rechercher"
    >
      <Search className="h-4 w-4" />
    </button>
  );

  return (
    <nav className="sticky top-0 z-50 border-b border-accent/20 bg-[oklch(0.15_0.025_280)]">
      <div className="flex h-14 items-center gap-3 px-4 sm:px-5">
        <Link to="/" className="text-lg font-black tracking-[2px] text-brand-gradient sm:text-xl sm:tracking-[3px]">
          MANHWAVERSE
        </Link>

        {/* Desktop nav */}
        <ul className="ml-3 hidden flex-1 list-none items-center gap-1 md:flex">
          {items.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                icon={item.icon}
                exact={item.exact}
                accent={item.admin}
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        {desktopSearchTrigger}
        <div className="hidden md:block">{themeButton}</div>
        <div className="hidden md:block">{authButton}</div>

        {/* Mobile controls */}
        <div className="ml-auto flex items-center gap-2 md:hidden">
          {mobileSearchTrigger}
          {themeButton}
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={open}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-md border border-accent/30 bg-surface-2 transition",
              open && "border-mv-pink text-mv-pink"
            )}
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <>
          <div
            className="fixed inset-0 top-14 z-40 bg-black/60 backdrop-blur-sm md:hidden"
            onClick={close}
            aria-hidden="true"
          />
          <div className="animate-in slide-in-from-top-2 fade-in relative z-50 flex flex-col gap-1 border-t border-accent/20 bg-[oklch(0.15_0.025_280)] px-4 py-4 duration-200 md:hidden">
            <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[2px] text-muted-foreground">
              Menu
            </div>
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                icon={item.icon}
                exact={item.exact}
                accent={item.admin}
                onClick={close}
                mobile
              >
                {item.label}
              </NavLink>
            ))}
            <div className="mt-3 border-t border-accent/20 pt-3">
              {authButton}
            </div>
          </div>
        </>
      )}

      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </nav>
  );
}
