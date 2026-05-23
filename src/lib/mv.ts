// Helpers UI partagés (couleurs cartes, genres)
export const cardColors = [
  "linear-gradient(135deg,#1a0033,#3d1066)", // 0
  "linear-gradient(135deg,#0a2540,#1e5188)", // 1
  "linear-gradient(135deg,#2a0820,#7a1f55)", // 2
  "linear-gradient(135deg,#1a3a1a,#3d8a3d)", // 3
  "linear-gradient(135deg,#2a1a0a,#7a4520)", // 4
  "linear-gradient(135deg,#3a0a2a,#a02060)", // 5
  "linear-gradient(135deg,#0a1a3a,#2050a0)", // 6
  "linear-gradient(135deg,#1a0a3a,#5020a0)", // 7
];

export const genres = ["Action", "Fantasy", "Romance", "Isekai", "Murim", "Systeme"] as const;
export type Genre = (typeof genres)[number];

export const slugify = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
