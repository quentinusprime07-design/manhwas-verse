## Ce que j'ai lu dans ton fichier

Fichier monolithique de 2560 lignes : un lecteur de manhwa avec hero, ligne "Continuer", nouveautés, lignes par genre, classement, page Lecteur (sélecteur de chapitres, nav prev/next), Favoris, Historique, Profil, Auth (email + Google) et **mode admin** (création/édition/suppression de manhwas, import groupé d'URLs de chapitres). Données dans Supabase : tables `library` (catalogue global) et `profiles` (favoris + historique par utilisateur).

## Remarques importantes à te dire d'abord

1. **Sécurité — la table `library` est globale et écrite directement depuis le navigateur.** Avec les RLS actuelles probables, n'importe qui peut modifier le catalogue. Il faut une vraie séparation admin (rôle `admin` dans une table `user_roles`, pas un `localStorage.mv_admin`).
2. **`isAdmin = localStorage.getItem('mv_admin')`** — contournable en une ligne dans la console. À remplacer par un check serveur.
3. **Clés Supabase en dur** dans le HTML — on bascule sur **Lovable Cloud** (intégré, pas de clés à gérer).
4. **`signInWithOAuth('google')`** direct — sur Lovable Cloud il faut passer par le broker Lovable (`lovable.auth.signInWithOAuth`).
5. **`saveLibToCloud` upsert TOUS les manhwas à chaque sauvegarde** — très inefficace, à remplacer par un upsert ciblé.
6. **Tout dans un seul fichier** — pas de routes (les "pages" sont des `<div class="page">` togglés). On va vraiment router avec TanStack Router.

## Plan de reconstruction (par étapes)

Étape 1 — Fondations (cette étape)
- Activer Lovable Cloud
- Créer le design system (couleurs `--acc #ff3b5c`, `--acc2 #7c5cfc`, fond `#0a0a0f`) dans `src/styles.css` en tokens `oklch`
- Layout racine avec navbar (logo dégradé, recherche, bouton compte)
- Routes : `/`, `/manga/$slug`, `/manga/$slug/$chapter`, `/favoris`, `/historique`, `/profil`, `/admin`, `/login`
- Schéma DB : `library` (avec colonne `owner` ou public read), `profiles`, `favorites`, `reading_history`, `user_roles` + RLS propres
- Auth email/password + Google via le broker Lovable

Étape 2 — Catalogue + Lecteur
- Page d'accueil : hero rotatif, "Continuer la lecture", "Nouveautés", lignes par genre, classement Top 10
- Page manga (détails + liste chapitres)
- Lecteur : scroll vertical, sélecteur de chapitres, nav prev/next, sauvegarde de progression

Étape 3 — Compte utilisateur
- Favoris (toggle ❤️ sur les cartes)
- Historique avec barre de progression
- Page Profil

Étape 4 — Admin
- Page `/admin` protégée par le rôle `admin` (vérif serveur)
- Formulaire add/edit manhwa + import groupé d'URLs

## Détails techniques

- Lectures côté client via `@/integrations/supabase/client` pour les données publiques (catalogue) ; écritures admin et données utilisateur via `createServerFn` avec `requireSupabaseAuth`
- Images couvertures : `<img loading="lazy">` avec fallback coloré comme dans l'original
- TanStack Query partout pour le cache, invalidation après mutation
- `react-router-dom` interdit — uniquement `@tanstack/react-router`

## Question

Je commence par l'**Étape 1** (fondations + Cloud + design system + routes vides + schéma DB) ? Les étapes suivantes viendront ensuite, pour pouvoir tester au fur et à mesure.