/**
 * Couvertures optimisées : passe par un CDN d'images (redimensionnement + WebP + cache)
 * pour que les couvertures des sites externes chargent beaucoup plus vite.
 */
export function coverUrl(url: string | null | undefined, width: number): string | null {
  if (!url) return null;
  if (!/^https?:/.test(url) || url.includes("wsrv.nl")) return url;
  const w = Math.round(width * 2); // écrans haute densité
  return `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=${w}&output=webp&q=75&we`;
}
