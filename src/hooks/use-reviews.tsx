import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export type Review = {
  id: string;
  manga_id: string;
  username: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
  is_owner?: boolean;
};

// La table `reviews` et la vue `reviews_public` ne sont pas dans les types
// générés : on caste le client.
const db = supabase as unknown as {
  from: (t: string) => any;
  rpc: (fn: string, args?: Record<string, unknown>) => any;
};

export function useReviews(mangaId: string | undefined) {
  return useQuery({
    queryKey: ["reviews", mangaId],
    enabled: !!mangaId,
    queryFn: async () => {
      // Lecture publique via une vue qui n'expose pas user_id.
      const { data, error } = await db
        .from("reviews_public")
        .select("id, manga_id, rating, comment, username, created_at, updated_at")
        .eq("manga_id", mangaId)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Review[];
    },
  });
}

export function useMyReview(mangaId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-review", mangaId, user?.id],
    enabled: !!mangaId && !!user,
    queryFn: async () => {
      const { data, error } = await db
        .from("reviews")
        .select("*")
        .eq("manga_id", mangaId)
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as Review | null;
    },
  });
}

export function useUpsertReview() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: {
      mangaId: string;
      rating: number;
      comment: string;
      username: string | null;
    }) => {
      if (!user) throw new Error("Connecte-toi pour donner ton avis");
      if (p.rating < 1 || p.rating > 5) throw new Error("Note invalide");
      if (p.comment.length > 1000) throw new Error("Commentaire trop long");
      const { error } = await db.from("reviews").upsert(
        {
          user_id: user.id,
          manga_id: p.mangaId,
          rating: p.rating,
          comment: p.comment.trim() || null,
          username: p.username,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,manga_id" },
      );
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["reviews", vars.mangaId] });
      qc.invalidateQueries({ queryKey: ["my-review", vars.mangaId] });
      toast.success("Avis publié");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteReview() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (mangaId: string) => {
      if (!user) throw new Error("Non connecté");
      const { error } = await db
        .from("reviews")
        .delete()
        .eq("manga_id", mangaId)
        .eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: (_d, mangaId) => {
      qc.invalidateQueries({ queryKey: ["reviews", mangaId] });
      qc.invalidateQueries({ queryKey: ["my-review", mangaId] });
      toast.success("Avis supprimé");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
