/**
 * Système premium : le dernier chapitre d'un manhwa est réservé aux membres
 * premium pendant 2 jours après son ajout, puis devient gratuit pour tous.
 */
export const PREMIUM_DAYS = 2;
const WINDOW_MS = PREMIUM_DAYS * 24 * 60 * 60 * 1000;

/** Shared access rule for the menu and the X-Manhwa collection. */
export function hasPremiumAccess(
  profile: { is_premium: boolean; premium_until?: string | null } | null | undefined,
  isAdmin: boolean,
  now = Date.now(),
): boolean {
  if (isAdmin) return true;
  if (!profile?.is_premium) return false;
  if (!profile.premium_until) return true;
  return new Date(profile.premium_until).getTime() > now;
}

type PremiumManga = {
  chapter_count?: number | null;
  last_chapter_at?: string | null;
  updated_at?: string | null;
};

/** Date à laquelle le dernier chapitre devient gratuit (null si déjà gratuit). */
export function freeAt(manga: PremiumManga | null | undefined): Date | null {
  if (!manga) return null;
  const base = manga.last_chapter_at ?? manga.updated_at;
  if (!base) return null;
  const d = new Date(new Date(base).getTime() + WINDOW_MS);
  return isNaN(d.getTime()) ? null : d;
}

/** Le dernier chapitre est-il encore dans la fenêtre premium ? */
export function isLatestPremium(manga: PremiumManga | null | undefined): boolean {
  const count = manga?.chapter_count ?? 0;
  if (count <= 0) return false;
  const at = freeAt(manga);
  return !!at && at.getTime() > Date.now();
}

/** Chapitre verrouillé pour ce lecteur ? (index 0-based) */
export function isChapterLocked(
  manga: PremiumManga | null | undefined,
  chapterIndex: number,
  isPremium: boolean,
): boolean {
  if (isPremium) return false;
  const count = manga?.chapter_count ?? 0;
  return count > 0 && chapterIndex === count - 1 && isLatestPremium(manga);
}

/** « 1j 04h 12m » — temps restant avant la sortie gratuite. */
export function countdownLabel(target: Date | null): string {
  if (!target) return "";
  const ms = target.getTime() - Date.now();
  if (ms <= 0) return "disponible";
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  if (d > 0) return `${d}j ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}
