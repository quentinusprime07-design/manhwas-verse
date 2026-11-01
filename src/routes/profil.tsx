import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { useEffect, useRef, useState } from "react";
import { Camera, Pencil, Check, X, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import {
  useProfile,
  useUpdateProfile,
  useUploadAvatar,
  useHistory,
  useFavorites,
  useLibrary,
} from "@/hooks/use-library";

export const Route = createFileRoute("/profil")({
  head: () => pageHead("Mon profil", "Ton profil, ton abonnement et tes statistiques de lecture ManhwaVerse."),
  component: Profil,
});

function Profil() {
  const { user, isAdmin, loading, signOut } = useAuth();
  const { data: profile } = useProfile();
  const { data: history = [] } = useHistory();
  const { data: favs } = useFavorites();
  const { data: lib = [] } = useLibrary();
  const update = useUpdateProfile();
  const upload = useUploadAvatar();
  const fileRef = useRef<HTMLInputElement>(null);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");

  useEffect(() => {
    if (profile?.username) setName(profile.username);
  }, [profile?.username]);

  if (loading) return <div className="p-8 text-center text-muted-foreground">Chargement…</div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="mb-3 text-2xl font-black">👤 Profil</h1>
        <p className="mb-4 text-sm text-muted-foreground">Connecte-toi pour accéder à ton profil.</p>
        <Link to="/login" className="inline-flex rounded-lg bg-brand-gradient px-5 py-2 text-sm font-semibold text-primary-foreground">
          Se connecter
        </Link>
      </div>
    );
  }

  // Stats de lecture
  const chaptersRead = history.reduce((acc, h) => acc + h.chapter_index + 1, 0);
  const seriesInProgress = history.length;
  const favCount = favs?.size ?? 0;
  const completed = history.filter((h) => {
    const m = lib.find((x) => x.id === h.manga_id);
    const total = m?.chapter_count ?? 0;
    return total > 0 && h.chapter_index + 1 >= total;
  }).length;

  const displayName = profile?.username || user.email?.split("@")[0] || "Lecteur";
  const initial = displayName.charAt(0).toUpperCase();

  const saveName = () => {
    const v = name.trim();
    if (v && v !== profile?.username) update.mutate({ username: v });
    setEditing(false);
  };

  return (
    <div className="mx-auto max-w-2xl px-5 py-8">
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-6 sm:flex-row sm:items-center sm:gap-6">
        {/* Avatar */}
        <div className="relative">
          <div className="grid h-24 w-24 place-items-center overflow-hidden rounded-full bg-brand-gradient text-3xl font-black text-primary-foreground shadow-glow">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="Avatar" className="h-full w-full object-cover" />
            ) : (
              initial
            )}
          </div>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={upload.isPending}
            className="absolute bottom-0 right-0 grid h-8 w-8 place-items-center rounded-full border-2 border-surface bg-mv-purple text-white transition hover:opacity-90 disabled:opacity-50"
            aria-label="Changer l'avatar"
          >
            <Camera className="h-4 w-4" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload.mutate(f);
              e.target.value = "";
            }}
          />
        </div>

        {/* Identité */}
        <div className="flex-1 text-center sm:text-left">
          {editing ? (
            <div className="flex items-center justify-center gap-2 sm:justify-start">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveName();
                  if (e.key === "Escape") setEditing(false);
                }}
                className="w-40 rounded-md border border-input bg-background px-2 py-1 text-lg font-bold outline-none focus:ring-1 focus:ring-ring"
              />
              <button onClick={saveName} className="grid h-8 w-8 place-items-center rounded-md bg-mv-green/20 text-mv-green">
                <Check className="h-4 w-4" />
              </button>
              <button onClick={() => setEditing(false)} className="grid h-8 w-8 place-items-center rounded-md bg-surface-2 text-muted-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 sm:justify-start">
              <h1 className="text-2xl font-black">{displayName}</h1>
              <button onClick={() => setEditing(true)} className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-surface-2 hover:text-foreground" aria-label="Modifier le pseudo">
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <p className="mt-1 text-sm text-muted-foreground">{user.email}</p>
          <span className="mt-2 inline-flex rounded-full border border-mv-purple/30 bg-mv-purple/10 px-2.5 py-0.5 text-[10px] uppercase tracking-[1px] text-mv-purple">
            {isAdmin ? "Admin" : "Lecteur"}
          </span>
          {(isAdmin || profile?.is_premium) && (
            <span className="ml-2 mt-2 inline-flex rounded-full border border-mv-gold/40 bg-mv-gold/10 px-2.5 py-0.5 text-[10px] uppercase tracking-[1px] text-mv-gold">
              👑 Premium{profile?.premium_until ? ` jusqu'au ${new Date(profile.premium_until).toLocaleDateString("fr-FR")}` : ""}
            </span>
          )}
          {!isAdmin && !profile?.is_premium && (
            <p className="mt-2 text-xs text-muted-foreground">👑 Premium : lis les nouveaux chapitres 2 jours avant tout le monde. Contacte l'admin pour l'activer.</p>
          )}
        </div>
      </div>

      {/* Statistiques */}
      <h2 className="mb-3 mt-8 text-sm font-black uppercase tracking-[2px] text-muted-foreground">
        Statistiques de lecture
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Chapitres lus" value={chaptersRead} />
        <Stat label="Séries en cours" value={seriesInProgress} />
        <Stat label="Séries terminées" value={completed} />
        <Stat label="Favoris" value={favCount} />
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/historique" className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold transition hover:border-mv-pink/50">
          📖 Mon historique
        </Link>
        <Link to="/favoris" className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold transition hover:border-mv-pink/50">
          ❤️ Mes favoris
        </Link>
        <button
          onClick={() => signOut()}
          className="ml-auto flex items-center gap-1.5 rounded-lg border border-accent/30 bg-surface px-4 py-2 text-sm hover:border-accent"
        >
          <LogOut className="h-4 w-4" /> Déconnexion
        </button>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4 text-center">
      <div className="text-3xl font-black text-brand-gradient">{value}</div>
      <div className="mt-1 text-[11px] uppercase tracking-[1px] text-muted-foreground">{label}</div>
    </div>
  );
}
