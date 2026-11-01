import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { hasPremiumAccess } from "@/lib/premium";

export type Manga = {
  id: string;
  title: string;
  genre: string;
  stars: number;
  col: number;
  cover: string | null;
  is_new: boolean;
  is_completed: boolean;
  is_paused: boolean;
  is_x_manhwa: boolean;
  chapters?: Array<{ urls?: string[] }> | null;
  chapter_count: number;
  updated_at: string;
  last_chapter_at?: string | null;
};

/**
 * Liste allégée : la vue `library_list` renvoie le nombre de chapitres au lieu
 * de leur contenu (plusieurs dizaines de Mo sinon).
 */
export function useLibrary() {
  const { user } = useAuth();
  const premium = useIsPremium();
  return useQuery({
    queryKey: ["library", user?.id, premium],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library_list" as never)
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      const all = (data ?? []) as unknown as Manga[];
      // Les X-Manhwa sont invisibles pour les non-premium (accueil, recherche, favoris…).
      return premium ? all : all.filter((m) => !m.is_x_manhwa);
    },
  });
}

/** Chapitres complets d'un seul titre (chargés à la demande). */
export function useMangaChapters(id: string | undefined) {
  return useQuery({
    queryKey: ["library-chapters", id],
    enabled: !!id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("library")
        .select("chapters")
        .eq("id", id!)
        .maybeSingle();
      if (error) throw error;
      return (data?.chapters ?? []) as unknown as Array<{ urls?: string[] }>;
    },
  });
}

export function useFavorites() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["favorites", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("favorites")
        .select("manga_id");
      if (error) throw error;
      return new Set(data.map((d) => d.manga_id));
    },
  });
}

export function useToggleFavorite() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ mangaId, on }: { mangaId: string; on: boolean }) => {
      if (!user) throw new Error("Connecte-toi pour ajouter aux favoris");
      if (on) {
        const { error } = await supabase
          .from("favorites")
          .insert({ manga_id: mangaId, user_id: user.id });
        if (error && error.code !== "23505") throw error;
      } else {
        const { error } = await supabase
          .from("favorites")
          .delete()
          .eq("manga_id", mangaId)
          .eq("user_id", user.id);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["favorites"] }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useHistory() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["history", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reading_history")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveProgress() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { mangaId: string; chapterIndex: number; pageIndex?: number }) => {
      if (!user) return;
      const { error } = await supabase.from("reading_history").upsert(
        {
          user_id: user.id,
          manga_id: p.mangaId,
          chapter_index: p.chapterIndex,
          page_index: p.pageIndex ?? 0,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,manga_id" },
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["history"] }),
  });
}

export type Profile = {
  id: string;
  username: string | null;
  email: string | null;
  avatar_url: string | null;
  is_premium: boolean;
  premium_until: string | null;
};

export function useProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, email, avatar_url, is_premium, premium_until")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
}

/** Le lecteur connecté a-t-il un accès premium actif ? (les admins l'ont aussi) */
export function useIsPremium() {
  const { isAdmin } = useAuth();
  const { data: profile } = useProfile();
  return hasPremiumAccess(profile, isAdmin);
}

export function useUpdateProfile() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: { username?: string; avatar_url?: string }) => {
      if (!user) throw new Error("Non connecté");
      const { error } = await supabase
        .from("profiles")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Profil mis à jour");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUploadAvatar() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      if (!user) throw new Error("Non connecté");
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${user.id}/avatar.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data, error: signErr } = await supabase.storage
        .from("avatars")
        .createSignedUrl(path, 60 * 60 * 24 * 365);
      if (signErr) throw signErr;
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: data.signedUrl, updated_at: new Date().toISOString() })
        .eq("id", user.id);
      if (error) throw error;
      return data.signedUrl;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Avatar mis à jour");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
