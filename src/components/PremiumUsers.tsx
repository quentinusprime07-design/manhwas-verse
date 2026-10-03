import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { listUsers, setUserPremium, premiumStats } from "@/lib/premium.functions";

export function PremiumUsers() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [days, setDays] = useState(30);
  const qc = useQueryClient();
  const fetchUsers = useServerFn(listUsers);
  const setPremium = useServerFn(setUserPremium);
  const fetchStats = useServerFn(premiumStats);
  const { data: stats } = useQuery({ queryKey: ["admin-premium-stats"], enabled: open, queryFn: () => fetchStats() });

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["admin-users", search],
    enabled: open,
    queryFn: () => fetchUsers({ data: { search: search || undefined } }),
  });

  const mut = useMutation({
    mutationFn: (v: { userId: string; is_premium: boolean }) =>
      setPremium({ data: { ...v, days } }),
    onSuccess: () => {
      toast.success("Premium mis à jour");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-premium-stats"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mb-6 rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-bold"
      >
        <span>👑 Premium — tableau de bord</span>
        <span className={`transition-transform ${open ? "rotate-90" : ""}`}>›</span>
      </button>
      {open && (
        <div className="border-t border-border p-4">
          {stats && (
            <div className="mb-5">
              <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ["Membres", stats.totalMembers],
                  ["Premium actifs", stats.premiumCount],
                  ["Illimités", stats.unlimitedCount],
                  ["Expirent < 7 j", stats.expiringSoon],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-lg border border-border bg-surface-2 p-3 text-center">
                    <div className="text-2xl font-black text-mv-gold">{v}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{l}</div>
                  </div>
                ))}
              </div>
              <div className="mb-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">Abonnements actifs</div>
              {stats.active.length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucun abonnement actif.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <thead className="bg-surface-2 text-left text-muted-foreground">
                      <tr><th className="p-2">Membre</th><th className="p-2">Expiration</th><th className="p-2">Restant</th></tr>
                    </thead>
                    <tbody>
                      {stats.active.map((u) => {
                        const left = u.premium_until ? Math.ceil((new Date(u.premium_until).getTime() - Date.now()) / 86_400_000) : null;
                        return (
                          <tr key={u.id} className="border-t border-border">
                            <td className="p-2"><div className="font-semibold">{u.username || "—"}</div><div className="text-muted-foreground">{u.email}</div></td>
                            <td className="p-2">{u.premium_until ? new Date(u.premium_until).toLocaleDateString("fr-FR") : "Illimité"}</td>
                            <td className={`p-2 font-bold ${left !== null && left <= 7 ? "text-destructive" : "text-mv-gold"}`}>{left === null ? "∞" : `${left} j`}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher email ou pseudo…"
              className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
            />
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              Durée
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground"
              >
                <option value={7}>7 jours</option>
                <option value={30}>30 jours</option>
                <option value={90}>90 jours</option>
                <option value={365}>1 an</option>
                <option value={0}>Illimité</option>
              </select>
            </label>
          </div>
          {isLoading ? (
            <p className="text-xs text-muted-foreground">Chargement…</p>
          ) : users.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucun compte.</p>
          ) : (
            <ul className="divide-y divide-border">
              {users.map((u) => {
                const active =
                  u.is_premium && (!u.premium_until || new Date(u.premium_until).getTime() > Date.now());
                return (
                  <li key={u.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{u.username || "—"}</div>
                      <div className="truncate text-xs text-muted-foreground">{u.email}</div>
                      {active && (
                        <div className="text-[10px] text-mv-gold">
                          👑 Premium{u.premium_until ? ` jusqu'au ${new Date(u.premium_until).toLocaleDateString("fr-FR")}` : " illimité"}
                        </div>
                      )}
                    </div>
                    <button
                      disabled={mut.isPending}
                      onClick={() => mut.mutate({ userId: u.id, is_premium: !active })}
                      className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold ${
                        active
                          ? "border border-border bg-surface-2"
                          : "bg-brand-gradient text-primary-foreground"
                      }`}
                    >
                      {active ? "Retirer" : "Activer"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
