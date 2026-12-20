# Diagnostic complet — Tatami (pilotage CDP, 2026-11-25)

Application pilotée via Chrome DevTools Protocol (port 9223) sur le build de dev
(`pnpm tauri dev`, Next.js 16.4.2 + Tauri debug). Aucune erreur console capturée
pendant la navigation.

## 1. Écrans principaux

### Accueil
- **OK** — affiche « 23 lus récemment · 5 favoris », liste « Continuer la lecture » (22 entrées),
  « Vos signets » (3 pages marquées), « Vos favoris » (5).
- Toggle **Incognito** présent (non testé en profondeur).
- Toast d'erreur affiché en haut quand un téléchargement échoue : `Téléchargement : fetchImage: pas de result`.

### Catalogues
- **OK** — « 1378 sources disponibles · 10 désactivées », réparties en 19 langues.
- Recherche de catalogue (par nom) + recherche globale (par titre de webtoon).
- 15 sources personnalisées importées.
- « Afficher les 10 sources désactivées » / « Tout réactiver ».

### Téléchargements
- **OK** — 110 webtoons, 1522 chapitres, 28,1 Go sur le disque, 23 à compléter.
- Import de dossier (.cbz) disponible.
- Chaque carte : statut (TERMINÉ/PARTIEL), boutons Lire / Choisir un chapitre / Reprendre la file / Supprimer.

### Paramètres
- **OK** — toutes les sections rendues : Contenu affiché, Catégories de favoris,
  Apparence, Langue, Dossier de téléchargement, Sauvegarde (export/import),
  Réseau, Veille des nouveautés, Notifications système, Démarrage automatique,
  Mises à jour (v0.2.0-rc.7, pas de canal), Journaux de diagnostic, Téléchargement,
  État des sources (aucune en échec), Catalogues affichés.

## 2. Fonctionnalités testées

| Fonctionnalité | Résultat | Détail |
|---|---|---|
| Recherche globale | ✅ fonctionne | 21 résultats pour « Dragon » ; 0 pour « Naruto » (probablement normal) |
| Fiche d'un webtoon | ✅ fonctionne | Résumé, statut, auteur, genres, note, 131 chapitres listés, sélection multiple |
| Ajout aux favoris | ✅ fonctionne | Toast « ajouté à vos favoris », bouton bascule en « ♥ Dans vos favoris », choix de catégorie |
| Signet (lecteur) | ✅ fonctionne | « Signet » → « Signet ✓ », apparaît dans « Vos signets » avec « Rouvrir » |
| Rouvrir un signet | ✅ fonctionne | Ouvre le lecteur sur le bon chapitre/page |
| Lecteur (webtoon) | ✅ fonctionne | Bande verticale, chapitres listés, contrôles (⤒ ← → ⤢ ▤, zoom 100 %) |
| Pages manquantes | ✅ géré | Message « 2 page(s) sur 40 ne sont pas servies par la source » + « Page indisponible chez la source » |
| Navigation chapitres | ✅ fonctionne | Liste des 131 chapitres, chapitre en cours marqué « Vous êtes ici · page 1/40 » |
| Téléchargement individuel (↓) | ❌ échec | `Téléchargement : fetchImage: pas de result` sur Ch. 1 de Duke Pendragon |
| Fiche MANGASORIGINES | ⚠️ partiel | « Aucun chapitre disponible sur cette source. » pour Raising Villains the Right Way |

## 3. Problèmes observés

1. **Téléchargement individuel échoue** — déclenché via le bouton ↓ sur la fiche de Duke Pendragon (KOFISCANS, Ch. 1) : le téléchargement s'arrête avec `fetchImage: pas de result`. Le toast d'erreur apparaît sur l'accueil. À investiguer (source qui ne sert pas l'image, ou problème de contrat fetchImage).
2. **Source MANGASORIGINES ne renvoie pas les chapitres** — la fiche de « Raising Villains the Right Way » affiche « Aucun chapitre disponible sur cette source. » alors que l'utilisateur a un historique de lecture (Chapitre 58). Soit la source est en panne, soit le cache des chapitres est vide pour cette source.
3. **Recherche globale lente** — affiche « Recherche en cours… » pendant plusieurs secondes avant d'afficher les résultats. Pas bloquant, mais UX à améliorer.
4. **Duke Pendragon (KOFISCANS) ajouté aux favoris et téléchargé** — conséquence du test : la série a été ajoutée aux favoris (catégorie « Sans catégorie ») et un téléchargement de Ch. 1 a été tenté (échoué). À nettoyer si besoin.

## 4. Points positifs

- Aucune erreur JavaScript console pendant toute la session de pilotage.
- Le lecteur gère proprement les pages manquantes (message explicite, pas d'image cassée).
- Les toasts de confirmation (favoris, signet) sont présents.
- La progression de lecture est mise à jour (« Vous êtes ici · page 1/40 »).
- Le message « 2 page(s) sur 40 ne sont pas servies par la source » est clair et actionnable.

## 5. Fonctionnalités non testées (par manque de temps / risque)

- Téléchargement multiple (sélection de plusieurs chapitres via « Choisir »).
- Import de dossier (.cbz).
- Export/Import de la sauvegarde JSON.
- Suppression d'un webtoon téléchargé.
- Catégories de favoris (ajout/suppression/réordonnancement).
- Incognito (toggle) — état non vérifié.
- Notifications système.
- Démarrage automatique.
- Vérification des mises à jour.
- Sources personnalisées (import/exécution d'un script .js).
- Signets : retrait (« Retirer »).
- Historique : « Oublier ».
- Navigation ← → dans le lecteur (chapitre précédent/suivant).
- Zoom (100 %) et plein écran (⤢).
- Mode ▤ (bande vs autre).
- Molette de défilement dans le lecteur.
- Recherche de catalogue (par nom de source).
- Filtre de contenu (Safe/Suggestive/Toutes).

## 6. Recommandations

1. Investiguer `fetchImage: pas de result` — vérifier si la source KOFISCANS sert bien les images pour Duke Pendragon Ch. 1, et si le contrat `fetchImage` renvoie bien un résultat.
2. Vérifier la source MANGASORIGINES (chapitres non chargés pour Raising Villains).
3. Considérer un indicateur de progression pour la recherche globale (actuellement « Recherche en cours… » sans pourcentage).
4. Nettoyer le téléchargement échoué et le favori Duke Pendragon ajoutés pendant le test si l'utilisateur ne les souhaite pas.

---
*Diagnostic réalisé par pilotage CDP automatique. Captures d'écran dans `%TEMP%/opencode/shots/`.*