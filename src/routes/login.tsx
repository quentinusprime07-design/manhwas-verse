import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { pageHead } from "@/lib/page-head";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { signInWithUsername } from "@/lib/username-login.functions";

export const Route = createFileRoute("/login")({
  head: () => pageHead("Connexion", "Connecte-toi à ton compte ManhwaVerse."),
  component: Login,
});

function Login() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) navigate({ to: "/" });
  }, [user, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "up") {
        const pseudo = username.trim();
        const slug = pseudo.toLowerCase().replace(/[^a-z0-9._-]/g, "");
        if (slug.length < 3) throw new Error("Pseudo trop court (3 caractères minimum, lettres/chiffres)");
        const { error } = await supabase.auth.signUp({
          email: `${slug}@users.manhwaverse.app`,
          password,
          options: { data: { username: pseudo } },
        });
        if (error) {
          if (/already|registered|exists/i.test(error.message)) throw new Error("Ce pseudo est déjà pris");
          throw error;
        }
        toast.success("Compte créé !");
      } else {
        const id = email.trim();
        if (id.includes("@")) {
          const { error } = await supabase.auth.signInWithPassword({ email: id, password });
          if (error) throw error;
        } else {
          const r = await signInWithUsername({ data: { username: id, password } });
          if (!r.ok) throw new Error(r.error);
          const { error } = await supabase.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token });
          if (error) throw error;
        }
        toast.success("Connecté");
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const res = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (res.error) toast.error(res.error.message);
  };

  return (
    <div className="mx-auto mt-24 max-w-sm rounded-2xl border border-accent/30 bg-surface p-6 shadow-card">
      <h1 className="mb-1 text-xl font-black">{mode === "in" ? "Se connecter" : "Créer un compte"}</h1>
      <p className="mb-4 text-xs text-muted-foreground">Accède à tes favoris et à ton historique</p>

      <button
        onClick={google}
        className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-100"
      >
        Continuer avec Google
      </button>

      <div className="my-3 flex items-center gap-2 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" /> ou <div className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} className="space-y-3">
        {mode === "up" && (
          <input
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Pseudo"
            className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
          />
        )}
        {mode === "in" && (
        <input
          type="text"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Pseudo ou email"
          className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
        />
        )}
        <input
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mot de passe"
          className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-brand-gradient py-2.5 text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-50"
        >
          {busy ? "…" : mode === "in" ? "Se connecter" : "Créer le compte"}
        </button>
      </form>

      <button
        onClick={() => setMode(mode === "in" ? "up" : "in")}
        className="mt-4 w-full text-center text-xs text-muted-foreground underline hover:text-foreground"
      >
        {mode === "in" ? "Pas encore de compte ? Inscris-toi" : "Déjà un compte ? Connecte-toi"}
      </button>
    </div>
  );
}
