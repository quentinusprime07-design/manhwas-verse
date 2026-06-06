# Commentaires & avis sur les manhwas

Permettre aux lecteurs de laisser un avis noté (1 à 5 étoiles) + un commentaire texte sur chaque manhwa, et d'afficher la note moyenne de la communauté.

## Ce que ça donne pour l'utilisateur

Sur la page d'un manhwa (`/manga/$slug`), une nouvelle section « Avis de la communauté » apparaît sous la liste des chapitres :

```text
┌──────────────────────────────────────────┐
│  Avis de la communauté                     │
│  ★★★★☆  4.2  · 37 avis                      │
│                                            │
│  [ Donne ton avis ]   (si connecté)        │
│   ★★★★★  ┌──────────────────────────┐      │
│          │ Écris ton commentaire... │      │
│          └──────────────────────────┘      │
│                          [ Publier ]       │
│                                            │
│  ── Lecteur123 · ★★★★★ · il y a 2j ──      │
│  « Une pépite, l'arc final est dingue. »   │
│  ── Manhwafan · ★★★★☆ · il y a 5j ──       │
│  « Bon début mais ça traîne au milieu. »   │
└──────────────────────────────────────────┘
```

- **Note moyenne** + nombre d'avis affichés en haut de la section (et aussi en badge sur la page).
- **Un avis par utilisateur et par manhwa** : si on a déjà noté, le formulaire se pré-remplit pour modifier son avis.
- Les **visiteurs non connectés** voient les avis mais ont un bouton « Connecte-toi pour donner ton avis ».
- Chacun peut **supprimer son propre avis**.

## Détails techniques

### Base de données — nouvelle table `reviews`
- Colonnes métier : `manga_id` (réf. library), `user_id`, `rating` (entier 1–5), `comment` (texte, max 1000), `username` (dénormalisé pour l'affichage public sans exposer la table profiles).
- Contrainte d'unicité `(user_id, manga_id)` → un seul avis par personne et par manhwa.
- Validation du `rating` (1–5) et longueur du commentaire via trigger (pas de CHECK avec fonctions non-immutables).
- `created_at` / `updated_at` + trigger `touch_updated_at`.

### Sécurité (RLS)
- **Lecture publique** : tout le monde (anon + authenticated) peut lire les avis → grant `SELECT` à `anon` et `authenticated`.
- **Écriture** : insert/update/delete réservés à `authenticated` et uniquement sur sa propre ligne (`auth.uid() = user_id`).
- Grant `ALL` à `service_role`.

### Lecture des données
- La note moyenne et la liste d'avis sont publiques → lecture via le client navigateur (`supabase.from("reviews")`), comme `useLibrary`.
- Nouveau hook `src/hooks/use-reviews.tsx` :
  - `useReviews(mangaId)` — liste des avis triés par date.
  - `useMyReview(mangaId)` — l'avis de l'utilisateur courant.
  - `useUpsertReview()` — créer/modifier (renseigne `username` depuis le profil).
  - `useDeleteReview()` — supprimer son avis.
  - invalidation TanStack Query après mutation.

### UI
- Nouveau composant `src/components/MangaReviews.tsx` (formulaire étoiles + liste), intégré dans `src/routes/manga.$slug.tsx`.
- Composant `StarRating` réutilisable (affichage + saisie interactive) stylé avec les tokens existants (`mv-gold`, `mv-pink`).
- Affichage de la note moyenne communauté en plus de `manga.stars` dans l'en-tête de la page manhwa.
- Toasts `sonner` pour les retours (publié, supprimé, erreur).

### Validation
- Côté client : `rating` 1–5 obligatoire, `comment` borné à 1000 caractères (zod).
- Côté base : trigger de validation en garde-fou.

## Hors périmètre (pour plus tard)
- Modération admin des avis, signalement, réponses imbriquées, likes sur les avis.
- Recalcul automatique de `library.stars` à partir des avis (on garde la note éditoriale séparée de la note communauté).