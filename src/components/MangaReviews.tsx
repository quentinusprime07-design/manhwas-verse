import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { StarRating } from "@/components/StarRating";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-library";
import {
  useReviews,
  useMyReview,
  useUpsertReview,
  useDeleteReview,
} from "@/hooks/use-reviews";

const MAX = 1000;

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86400000);
  if (d > 30) return new Date(iso).toLocaleDateString("fr-FR");
  if (d >= 1) return `il y a ${d} j`;
  const h = Math.floor(diff / 3600000);
  if (h >= 1) return `il y a ${h} h`;
  const m = Math.floor(diff / 60000);
  if (m >= 1) return `il y a ${m} min`;
  return "à l'instant";
}

export function MangaReviews({ mangaId }: { mangaId: string }) {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { data: reviews = [] } = useReviews(mangaId);
  const { data: mine } = useMyReview(mangaId);
  const upsert = useUpsertReview();
  const del = useDeleteReview();

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (mine) {
      setRating(mine.rating);
      setComment(mine.comment ?? "");
    }
  }, [mine]);

  const avg = useMemo(() => {
    if (!reviews.length) return 0;
    return reviews.reduce((a, r) => a + r.rating, 0) / reviews.length;
  }, [reviews]);

  const submit = () => {
    const username =
      profile?.username || user?.email?.split("@")[0] || "Lecteur";
    upsert.mutate({ mangaId, rating, comment, username });
  };

  return (
    <section className="mt-10">
      <h2 className="mb-4 flex items-center gap-3 text-sm font-black uppercase tracking-[2px]">
        Avis de la communauté
        {reviews.length > 0 && (
          <span className="flex items-center gap-1.5 text-xs font-semibold normal-case tracking-normal text-muted-foreground">
            <StarRating value={Math.round(avg)} readOnly size={14} />
            {avg.toFixed(1)} · {reviews.length} avis
          </span>
        )}
      </h2>

      {/* Formulaire */}
      {user ? (
        <div className="mb-6 rounded-xl border border-border bg-surface p-4">
          <div className="mb-3 flex items-center gap-3">
            <span className="text-xs font-semibold text-muted-foreground">
              Ta note
            </span>
            <StarRating value={rating} onChange={setRating} size={22} />
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, MAX))}
            placeholder="Partage ton avis sur ce manhwa…"
            rows={3}
            className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">
              {comment.length}/{MAX}
            </span>
            <button
              onClick={submit}
              disabled={upsert.isPending}
              className="rounded-lg bg-brand-gradient px-5 py-2 text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-50"
            >
              {mine ? "Mettre à jour" : "Publier"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mb-6 rounded-xl border border-border bg-surface p-4 text-center text-sm text-muted-foreground">
          <Link to="/login" className="font-semibold text-mv-pink hover:underline">
            Connecte-toi
          </Link>{" "}
          pour donner ton avis.
        </div>
      )}

      {/* Liste */}
      {reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucun avis pour le moment. Sois le premier !
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold">{r.username || "Lecteur"}</span>
                <StarRating value={r.rating} readOnly size={14} />
                <span className="text-xs text-muted-foreground">
                  {timeAgo(r.updated_at)}
                </span>
                {user?.id === r.user_id && (
                  <button
                    onClick={() => del.mutate(mangaId)}
                    disabled={del.isPending}
                    className="ml-auto grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-surface-2 hover:text-accent"
                    aria-label="Supprimer mon avis"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {r.comment && (
                <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/90">
                  {r.comment}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
